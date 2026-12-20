import UIKit
import ARKit
import AVFoundation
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
        button.setTitle("Desbloquear con Face ID o código", for: .normal)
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
    public let pluginMethods: [CAPPluginMethod] = ["status", "lock", "alerts", "schedule", "testAlert", "measure"].map {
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
                self.center.removePendingNotificationRequests(withIdentifiers: self.ids + ["hommy.test"])
                self.center.removeDeliveredNotifications(withIdentifiers: self.ids + ["hommy.test"])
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

    @objc func testAlert(_ call: CAPPluginCall) {
        center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { call.reject("Permite las notificaciones de Hommy en Ajustes."); return }
            let content = UNMutableNotificationContent()
            content.title = "Hommy"
            content.body = "Aviso de prueba. Las notificaciones locales funcionan."
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 10, repeats: false)
            self.center.add(UNNotificationRequest(identifier: "hommy.test", content: content, trigger: trigger)) { error in
                if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
            }
        }
    }

    @objc func measure(_ call: CAPPluginCall) {
        guard ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth) else {
            call.reject("Este dispositivo no ofrece profundidad LiDAR. Ingresa las medidas a mano.")
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { allowed in
            DispatchQueue.main.async {
                guard allowed else { call.reject("Permite el acceso a Cámara en Ajustes para medir."); return }
                guard let host = self.bridge?.viewController, host.presentedViewController == nil else {
                    call.reject("Cierra la ventana actual y vuelve a intentar."); return
                }
                let scanner = DepthScanner()
                scanner.modalPresentationStyle = .fullScreen
                scanner.onFinish = { result in call.resolve(result) }
                host.present(scanner, animated: true)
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

// The reticle stays at the optical image center in both portrait and landscape.
private final class DepthScanner: UIViewController {
    var onFinish: ((JSObject) -> Void)?
    private let camera = ARSCNView()
    private let hint = UILabel()
    private let mark = UIButton(type: .system)
    private var points: [SIMD3<Float>] = []
    private let steps = ["Marca la esquina superior izquierda", "Marca la esquina superior derecha", "Marca la esquina inferior derecha"]
    private var result: JSObject?

    override func viewDidLoad() {
        super.viewDidLoad()
        camera.frame = view.bounds
        camera.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(camera)
        let target = UILabel()
        target.text = "⊕"
        target.textColor = .white
        target.font = .systemFont(ofSize: 38)
        target.layer.shadowOpacity = 1
        target.layer.shadowRadius = 2
        hint.textColor = .white
        hint.textAlignment = .center
        hint.numberOfLines = 0
        hint.backgroundColor = UIColor.black.withAlphaComponent(0.75)
        hint.text = steps[0] + "\nApunta al marco, evita el vidrio."
        let cancel = UIButton(type: .system)
        cancel.setTitle("Cancelar", for: .normal)
        cancel.addTarget(self, action: #selector(cancelScan), for: .touchUpInside)
        let reset = UIButton(type: .system)
        reset.setTitle("Repetir", for: .normal)
        reset.addTarget(self, action: #selector(startOver), for: .touchUpInside)
        mark.setTitle("Marcar", for: .normal)
        mark.addTarget(self, action: #selector(capture), for: .touchUpInside)
        let bar = UIStackView(arrangedSubviews: [cancel, reset, mark])
        bar.backgroundColor = .black
        bar.tintColor = .white
        bar.distribution = .fillEqually
        for item in [target, hint, bar] as [UIView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            target.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            target.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            hint.topAnchor.constraint(equalTo: safe.topAnchor),
            hint.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            hint.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            hint.heightAnchor.constraint(greaterThanOrEqualToConstant: 80),
            bar.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            bar.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 56)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        let config = ARWorldTrackingConfiguration()
        config.frameSemantics.insert(.sceneDepth)
        camera.session.run(config)
    }

    override func viewWillDisappear(_ animated: Bool) {
        camera.session.pause()
        super.viewWillDisappear(animated)
    }

    private func finish(_ data: JSObject) {
        let reply = onFinish
        onFinish = nil
        dismiss(animated: true) { reply?(data) }
    }

    @objc private func cancelScan() { finish(["cancelled": true]) }

    @objc private func startOver() {
        points.removeAll()
        result = nil
        hint.text = steps[0]
        mark.setTitle("Marcar", for: .normal)
    }

    @objc private func capture() {
        if let result = result { finish(result); return }
        guard let frame = camera.session.currentFrame,
              case .normal = frame.camera.trackingState,
              let point = centerPoint(frame) else {
            hint.text = steps[points.count] + "\nFalta profundidad fiable. Acércate y apunta al marco."
            return
        }
        if let prev = points.last {
            let delta = point - prev
            let horizontal = hypotf(delta.x, delta.z)
            let aligned = points.count == 1 ? abs(delta.y) < 0.08 && horizontal > 0.1 :
                horizontal < 0.10 && delta.y < -0.1
            guard aligned else {
                hint.text = steps[points.count] + "\nRevisa la alineación o pulsa Repetir."
                return
            }
        }
        points.append(point)
        guard points.count == 3 else { hint.text = steps[points.count]; return }
        let dx = points[1] - points[0]
        let width = Double(hypotf(dx.x, dx.z))
        let height = Double(points[1].y - points[2].y)
        result = ["width": width, "height": height]
        hint.text = String(format: "Ancho %.2f m · Alto %.2f m\nEstimación. Verifica con cinta.", width, height)
        mark.setTitle("Aplicar", for: .normal)
    }

    private func centerPoint(_ frame: ARFrame) -> SIMD3<Float>? {
        guard let depth = frame.sceneDepth, let confidence = depth.confidenceMap else { return nil }
        let map = depth.depthMap
        let w = CVPixelBufferGetWidth(map), h = CVPixelBufferGetHeight(map)
        guard w > 5, h > 5, w == CVPixelBufferGetWidth(confidence), h == CVPixelBufferGetHeight(confidence),
              CVPixelBufferGetPixelFormatType(map) == kCVPixelFormatType_DepthFloat32,
              CVPixelBufferLockBaseAddress(map, .readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(map, .readOnly) }
        guard CVPixelBufferLockBaseAddress(confidence, .readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(confidence, .readOnly) }
        guard let values = CVPixelBufferGetBaseAddress(map),
              let quality = CVPixelBufferGetBaseAddress(confidence) else { return nil }
        var samples = [Float]()
        for y in (h/2-2)...(h/2+2) {
            let row = values.advanced(by: y * CVPixelBufferGetBytesPerRow(map)).assumingMemoryBound(to: Float.self)
            let scores = quality.advanced(by: y * CVPixelBufferGetBytesPerRow(confidence)).assumingMemoryBound(to: UInt8.self)
            for x in (w/2-2)...(w/2+2) where Int(scores[x]) >= ARConfidenceLevel.medium.rawValue {
                if row[x] > 0.25 && row[x] < 5 { samples.append(row[x]) }
            }
        }
        guard samples.count >= 13 else { return nil }
        samples.sort()
        guard samples[samples.count * 3 / 4] - samples[samples.count / 4] < 0.05 else { return nil }
        let distance = samples[samples.count / 2]
        let lens = frame.camera.intrinsics
        let size = frame.camera.imageResolution
        let x = (Float(size.width)/2 - lens.columns.2.x) / lens.columns.0.x
        let y = (Float(size.height)/2 - lens.columns.2.y) / lens.columns.1.y
        let world = frame.camera.transform * SIMD4<Float>(x * distance, -y * distance, -distance, 1)
        return SIMD3<Float>(world.x, world.y, world.z)
    }
}
