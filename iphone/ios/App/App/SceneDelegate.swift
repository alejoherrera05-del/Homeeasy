import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = HommyController()
        window?.makeKeyAndVisible()
        if protectedSession { cover(windowScene) }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    private var shield: UIWindow?
    private var authentication: LAContext?
    private var attempted = false
    private var protectedSession: Bool { UserDefaults.standard.bool(forKey: "hommy.lock") }

    private func cover(_ scene: UIWindowScene) {
        guard shield == nil else { return }
        window?.endEditing(true)
        let screen = UIViewController()
        screen.view.backgroundColor = .systemBackground
        let button = UIButton(type: .system)
        button.setTitle("Desbloquear Hommy", for: .normal)
        button.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        button.addTarget(self, action: #selector(unlock), for: .touchUpInside)
        button.translatesAutoresizingMaskIntoConstraints = false
        screen.view.addSubview(button)
        NSLayoutConstraint.activate([
            button.centerXAnchor.constraint(equalTo: screen.view.centerXAnchor),
            button.centerYAnchor.constraint(equalTo: screen.view.centerYAnchor)
        ])
        let overlay = UIWindow(windowScene: scene)
        overlay.windowLevel = .alert + 1
        overlay.rootViewController = screen
        shield = overlay
        overlay.makeKeyAndVisible()
    }

    func sceneWillResignActive(_ scene: UIScene) {
        if protectedSession, let display = scene as? UIWindowScene { cover(display) }
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        authentication?.invalidate()
        authentication = nil
        attempted = false
        if protectedSession, let display = scene as? UIWindowScene { cover(display) }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        if !protectedSession { reveal(); return }
        if !attempted { unlock() }
    }

    private func reveal() {
        shield?.isHidden = true
        shield = nil
        attempted = false
        window?.makeKeyAndVisible()
    }

    @objc private func unlock() {
        guard shield != nil, authentication == nil else { return }
        let context = LAContext()
        authentication = context
        attempted = true
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Desbloquea Hommy") { ok, _ in
            DispatchQueue.main.async {
                guard self.authentication === context else { return }
                self.authentication = nil
                if ok { self.reveal() }
            }
        }
    }
}

import LocalAuthentication
import UserNotifications

final class HommyController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HommyPlugin())
    }
}

@objc(HommyPlugin)
public final class HommyPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HommyPlugin"
    public let jsName = "Hommy"
    public let pluginMethods: [CAPPluginMethod] = ["status", "lock", "alerts", "schedule"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private let prefs = UserDefaults.standard
    private let center = UNUserNotificationCenter.current()
    private let ids = (0..<60).map { "hommy.agenda.\($0)" }
    private var generation = 0

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["lock": prefs.bool(forKey: "hommy.lock"),
                      "alerts": prefs.bool(forKey: "hommy.alerts")])
    }

    @objc func lock(_ call: CAPPluginCall) {
        guard let enabled = call.getBool("enabled") else { call.reject("Falta la opción"); return }
        DispatchQueue.main.async {
            let context = LAContext()
            context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Confirma el cambio de bloqueo de Hommy") { ok, _ in
                guard ok else { call.reject("No se pudo confirmar tu identidad. Revisa el código del iPhone."); return }
                self.prefs.set(enabled, forKey: "hommy.lock")
                self.status(call)
            }
        }
    }

    @objc func alerts(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.generation += 1
            let request = self.generation
            guard call.getBool("enabled") == true else {
                self.prefs.set(false, forKey: "hommy.alerts")
                self.center.removePendingNotificationRequests(withIdentifiers: self.ids)
                self.center.removeDeliveredNotifications(withIdentifiers: self.ids)
                self.status(call)
                return
            }
            self.center.requestAuthorization(options: [.alert, .sound]) { allowed, _ in
                DispatchQueue.main.async {
                    guard self.generation == request, allowed else {
                        call.reject("Revisa los permisos en Ajustes → Notificaciones → Hommy.")
                        return
                    }
                    self.prefs.set(true, forKey: "hommy.alerts")
                    self.status(call)
                }
            }
        }
    }

    @objc func schedule(_ call: CAPPluginCall) {
        let times = call.getArray("times") as? [NSNumber] ?? []
        DispatchQueue.main.async {
            guard self.prefs.bool(forKey: "hommy.alerts") else { call.resolve(); return }
            self.center.removePendingNotificationRequests(withIdentifiers: self.ids)
            for (id, time) in zip(self.ids, times) {
                let delay = time.doubleValue / 1000 - Date().timeIntervalSince1970
                guard delay > 0 else { continue }
                let message = UNMutableNotificationContent()
                message.title = "Hommy"
                message.body = "Tienes un evento de agenda en 15 minutos."
                message.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
                self.center.add(UNNotificationRequest(identifier: id, content: message, trigger: trigger)) { error in
                    if let error = error { NSLog("Hommy: %@", error.localizedDescription) }
                }
            }
            call.resolve()
        }
    }
}
