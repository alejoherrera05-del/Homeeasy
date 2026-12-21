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
    public let pluginMethods: [CAPPluginMethod] = ["status", "offline", "lock", "alerts", "bindAlerts", "team", "schedule", "testAlert", "place", "diagnostics", "shareReport"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private let prefs = UserDefaults.standard
    private let center = UNUserNotificationCenter.current()
    private let ids = (0..<60).map { "hommy.agenda.\($0)" }
    private var generation = 0

    // The offline directory is private to this installation and excluded from backups.
    private var unlockedOwner: String?
    private func localDirectory(_ uid: String) throws -> URL {
        var dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("Offline", isDirectory: true).appendingPathComponent(uid, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true,
            attributes: [.protectionKey: FileProtectionType.complete])
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try dir.setResourceValues(flags)
        return dir
    }

    @objc func offline(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let uid = call.getString("uid"), uid.range(of: "^[a-zA-Z0-9_-]{1,128}$", options: .regularExpression) != nil,
                  let action = call.getString("action") else { call.reject("Usuario no válido."); return }
            let active = "hommy.local.owner"
            do {
                let dir = try self.localDirectory(uid)
                let cache = dir.appendingPathComponent("index.json")
                let drafts = dir.appendingPathComponent("drafts.json")
                let fs = FileManager.default
                if action == "forget" {
                    if self.prefs.string(forKey: active) == uid {
                        self.prefs.removeObject(forKey: active)
                        self.unlockedOwner = nil
                    }
                    if fs.fileExists(atPath: cache.path) { try fs.removeItem(at: cache) }
                    call.resolve()
                    return
                }
                if action == "sync", let payload = call.getString("payload") {
                    if let previous = self.prefs.string(forKey: active), previous != uid {
                        self.unlockedOwner = nil
                        self.prefs.removeObject(forKey: active)
                        let old = try self.localDirectory(previous).appendingPathComponent("index.json")
                        if fs.fileExists(atPath: old.path) { try fs.removeItem(at: old) }
                    }
                    try Data(payload.utf8).write(to: cache, options: [.atomic, .completeFileProtection])
                    self.prefs.set(uid, forKey: active)
                    call.resolve()
                    return
                }
                guard self.prefs.string(forKey: active) == uid else {
                    call.reject("Conéctate y abre Inicio para actualizar tu copia."); return
                }
                if action == "read" {
                    let auth = LAContext()
                    auth.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Abre tus datos de Hommy sin conexión") { ok, _ in
                        DispatchQueue.main.async {
                            guard ok, self.prefs.string(forKey: active) == uid else {
                                call.reject("Desbloquea tu iPhone para consultar la copia."); return
                            }
                            do {
                                let text = try String(contentsOf: cache, encoding: .utf8)
                                let pending = fs.fileExists(atPath: drafts.path) ? try String(contentsOf: drafts, encoding: .utf8) : "[]"
                                self.unlockedOwner = uid
                                call.resolve(["payload":text,"drafts":pending])
                            } catch { call.reject("Actualiza la copia desde Inicio.") }
                        }
                    }
                    return
                }
                if action == "lock" { self.unlockedOwner = nil; call.resolve(); return }
                guard self.unlockedOwner == uid, action == "save", let payload = call.getString("payload") else {
                    call.reject("Abre de nuevo tu copia para guardar."); return
                }
                try Data(payload.utf8).write(to: drafts, options: [.atomic,.completeFileProtection])
                call.resolve()
            } catch { call.reject("No se pudo guardar. Comprueba el espacio del iPhone.") }
        }
    }

    @objc func diagnostics(_ call: CAPPluginCall) {
        center.getNotificationSettings { settings in
            self.center.getPendingNotificationRequests { requests in
                DispatchQueue.main.async {
                    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "?"
                    let camera: String
                    switch AVCaptureDevice.authorizationStatus(for: .video) {
                    case .authorized: camera = "permitida"
                    case .notDetermined: camera = "sin solicitar"
                    default: camera = "restringida"
                    }
                    let alerts: String
                    switch settings.authorizationStatus {
                    case .authorized: alerts = "permitidos"
                    case .notDetermined: alerts = "sin solicitar"
                    case .provisional, .ephemeral: alerts = "provisionales"
                    default: alerts = "desactivados"
                    }
                    let context = LAContext()
                    let biometric = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
                    let pending = requests.filter { $0.identifier.hasPrefix("hommy.agenda.") }.count
                    let lines = [
                        "iOS " + UIDevice.current.systemVersion + " · Compilación " + version,
                        "Biometría " + (biometric ? "disponible" : "no disponible"),
                        "Cámara " + camera,
                        "ARKit " + (ARWorldTrackingConfiguration.isSupported ? "compatible" : "no disponible"),
                        "Profundidad " + (ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth) ? "compatible" : "no disponible"),
                        "Avisos " + alerts + " · Agenda pendiente " + String(pending)
                    ]
                    call.resolve(["summary": lines.joined(separator: "\n")])
                }
            }
        }
    }

    @objc func shareReport(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), text.hasPrefix("Hommy · Informe de diagnóstico"),
              text.utf8.count < 32000 else { call.reject("Informe inválido"); return }
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController, host.presentedViewController == nil else {
                call.reject("Cierra la ventana actual primero."); return
            }
            let share = UIActivityViewController(activityItems: [text], applicationActivities: nil)
            if let pop = share.popoverPresentationController {
                pop.sourceView = host.view
                pop.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            share.completionWithItemsHandler = { _, completed, _, error in
                if let error = error { call.reject(error.localizedDescription) }
                else { call.resolve(["shared": completed]) }
            }
            host.present(share, animated: true)
        }
    }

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

    private func clearAlerts() {
        generation += 1
        prefs.set(false, forKey: "hommy.alerts")
        prefs.removeObject(forKey: "hommy.owner")
        center.removeAllPendingNotificationRequests()
        center.removeAllDeliveredNotifications()
    }

    private func ownsAlerts(_ call: CAPPluginCall) -> Bool {
        guard let owner = call.getString("owner"), !owner.isEmpty else { return false }
        return prefs.bool(forKey: "hommy.alerts") && prefs.string(forKey: "hommy.owner") == owner
    }

    @objc func bindAlerts(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.prefs.bool(forKey: "hommy.alerts") && !self.ownsAlerts(call) { self.clearAlerts() }
            self.status(call)
        }
    }

    @objc func alerts(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard call.getBool("enabled") == true else {
                self.clearAlerts()
                self.status(call)
                return
            }
            guard let owner = call.getString("owner"), !owner.isEmpty else {
                call.reject("Falta la sesión de Hommy.")
                return
            }
            self.generation += 1
            let request = self.generation
            self.center.requestAuthorization(options: [.alert, .sound]) { allowed, _ in
                DispatchQueue.main.async {
                    guard self.generation == request, allowed else {
                        call.reject("Revisa los permisos en Ajustes → Notificaciones → Hommy.")
                        return
                    }
                    self.prefs.set(owner, forKey: "hommy.owner")
                    self.prefs.set(true, forKey: "hommy.alerts")
                    self.status(call)
                }
            }
        }
    }

    @objc func team(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.ownsAlerts(call), let body = call.getString("body"), !body.isEmpty else {
                call.reject("Avisos desactivados.")
                return
            }
            let message = UNMutableNotificationContent()
            message.title = "Hommy"
            message.body = String(body.prefix(160))
            message.sound = .default
            message.threadIdentifier = "hommy.equipo"
            let request = UNNotificationRequest(identifier: "hommy.equipo." + UUID().uuidString,
                                                content: message, trigger: nil)
            self.center.add(request) { error in
                if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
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

    @objc func place(_ call: CAPPluginCall) {
        guard ARWorldTrackingConfiguration.isSupported else {
            call.reject("La cámara AR requiere un iPhone compatible. Puedes seguir usando la vista 3D.")
            return
        }
        guard let w = call.getDouble("width"), let h = call.getDouble("height"),
              (0.1...8).contains(w), (0.1...8).contains(h),
              let encoded = call.getString("base64"), encoded.count <= 33554432,
              let data = Data(base64Encoded: encoded), data.starts(with: [80,75,3,4]) else {
            call.reject("Comprueba las medidas y el modelo."); return
        }
        AVCaptureDevice.requestAccess(for: .video) { allowed in
            guard allowed else { call.reject("Permite Cámara en Ajustes para usar AR."); return }
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".usdz")
            let cleanup = { try? FileManager.default.removeItem(at: url) }
            do {
                try data.write(to: url)
                let scene = try SCNScene(url: url, options: nil)
                let model = scene.rootNode.clone()
                DispatchQueue.main.async {
                    guard let host = self.bridge?.viewController, host.presentedViewController == nil else {
                        _ = cleanup()
                        call.reject("Cierra la ventana actual y vuelve a intentar."); return
                    }
                    let scanner = WindowPreview()
                    guard scanner.configure(model, Float(w), Float(h)) else {
                        _ = cleanup()
                        call.reject("No se pudo determinar el tamaño del modelo."); return
                    }
                    scanner.modalPresentationStyle = .fullScreen
                    scanner.onFinish = { _ = cleanup(); call.resolve() }
                    host.present(scanner, animated: true)
                }
            } catch { _ = cleanup(); call.reject("No se pudo cargar la tela en AR.") }
        }
    }

    @objc func schedule(_ call: CAPPluginCall) {
        guard let items = call.getArray("items", JSObject.self) else {
            call.reject("Agenda no válida.")
            return
        }
        DispatchQueue.main.async {
            guard self.ownsAlerts(call) else { call.reject("Avisos desactivados."); return }
            var requests: [UNNotificationRequest] = []
            for item in items.prefix(self.ids.count) {
                guard let time = item["at"] as? NSNumber, let body = item["body"] as? String else {
                    call.reject("Recordatorio no válido.")
                    return
                }
                let delay = time.doubleValue / 1000 - Date().timeIntervalSince1970
                guard delay > 0 else { continue }
                let message = UNMutableNotificationContent()
                message.title = "Hommy"
                message.body = String(body.prefix(100))
                message.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
                requests.append(UNNotificationRequest(identifier: self.ids[requests.count], content: message, trigger: trigger))
            }
            // Replace matching slots in place, keeping the team alerts and the test separate.
            self.center.removePendingNotificationRequests(withIdentifiers: Array(self.ids.dropFirst(requests.count)))
            let done = DispatchGroup()
            var failed = false
            for request in requests {
                done.enter()
                self.center.add(request) { error in
                    DispatchQueue.main.async {
                        if error != nil { failed = true }
                        done.leave()
                    }
                }
            }
            done.notify(queue: .main) {
                if failed { call.reject("No se pudieron programar todos los recordatorios.") }
                else { call.resolve(["scheduled": requests.count]) }
            }
        }
    }
}

private final class WindowPreview: UIViewController {
    var onFinish: (() -> Void)?
    private let viewAR = ARSCNView()
    private let content = SCNNode()
    private let hint = UILabel()
    private let guide = UIImageView()
    private let fallback = UIButton(type: .system)
    private var timer: Timer?
    private var placed = false
    private var lastTouch = CGPoint.zero
    private var sizeText = ""

    func configure(_ node: SCNNode, _ width: Float, _ height: Float) -> Bool {
        let (lo, hi) = node.boundingBox
        let dx = hi.x - lo.x, dy = hi.y - lo.y
        guard dx > 0, dy > 0 else { return false }
        node.pivot = SCNMatrix4MakeTranslation((lo.x + hi.x)/2, (lo.y + hi.y)/2, lo.z)
        node.scale = SCNVector3(width/dx, height/dy, width/dx)
        content.addChildNode(node)
        content.isHidden = true
        sizeText = String(format: "%.2f × %.2f m", width, height)
        return true
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        viewAR.frame = view.bounds
        viewAR.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        viewAR.autoenablesDefaultLighting = true
        viewAR.scene.rootNode.addChildNode(content)
        view.addSubview(viewAR)
        viewAR.addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(dragCurtain(_:))))
        view.backgroundColor = .black
        let safe = view.safeAreaLayoutGuide
        let close = UIButton(type: .system)
        close.setImage(UIImage(systemName: "xmark"), for: .normal)
        close.tintColor = .white
        close.accessibilityLabel = "Cerrar cámara"
        close.backgroundColor = UIColor.black.withAlphaComponent(0.56)
        close.layer.cornerRadius = 23
        close.addTarget(self, action: #selector(finish), for: .touchUpInside)
        let dimensions = UILabel()
        dimensions.text = "    " + sizeText.replacingOccurrences(of: ".", with: ",") + "    "
        dimensions.font = .monospacedDigitSystemFont(ofSize: 16, weight: .semibold)
        dimensions.textAlignment = .center
        dimensions.textColor = .white
        dimensions.backgroundColor = close.backgroundColor
        dimensions.clipsToBounds = true
        dimensions.layer.cornerRadius = 21
        guide.image = UIImage(systemName: "viewfinder")
        guide.contentMode = .scaleAspectFit
        guide.tintColor = .white
        guide.layer.shadowOpacity = 0.4
        guide.layer.shadowRadius = 5
        hint.numberOfLines = 0
        hint.textAlignment = .center
        hint.textColor = .white
        hint.font = .preferredFont(forTextStyle: .headline)
        hint.adjustsFontForContentSizeCategory = true
        let sheet = UIVisualEffectView(effect: UIBlurEffect(style: .systemChromeMaterialDark))
        sheet.layer.cornerRadius = 26
        sheet.layer.cornerCurve = .continuous
        sheet.clipsToBounds = true
        fallback.addTarget(self, action: #selector(action), for: .touchUpInside)
        fallback.backgroundColor = UIColor(red: 166/255, green: 69/255, blue: 90/255, alpha: 1)
        fallback.layer.cornerRadius = 15
        fallback.setTitleColor(.white, for: .normal)
        fallback.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        let stack = UIStackView(arrangedSubviews: [hint, fallback])
        stack.axis = .vertical
        stack.spacing = 15
        stack.translatesAutoresizingMaskIntoConstraints = false
        sheet.contentView.addSubview(stack)
        for item in [close,dimensions,guide,sheet] as [UIView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        NSLayoutConstraint.activate([
            close.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            close.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
            close.widthAnchor.constraint(equalToConstant: 46),
            close.heightAnchor.constraint(equalToConstant: 46),
            dimensions.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            dimensions.centerYAnchor.constraint(equalTo: close.centerYAnchor),
            dimensions.heightAnchor.constraint(equalToConstant: 42),
            guide.widthAnchor.constraint(equalToConstant: 96),
            guide.heightAnchor.constraint(equalToConstant: 96),
            guide.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            guide.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            sheet.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            sheet.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            sheet.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -12),
            stack.leadingAnchor.constraint(equalTo: sheet.contentView.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: sheet.contentView.trailingAnchor, constant: -16),
            stack.topAnchor.constraint(equalTo: sheet.contentView.topAnchor, constant: 20),
            stack.bottomAnchor.constraint(equalTo: sheet.contentView.bottomAnchor, constant: -16),
            fallback.heightAnchor.constraint(greaterThanOrEqualToConstant: 50)
        ])
        reset()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        let config = ARWorldTrackingConfiguration()
        config.planeDetection = [.vertical]
        if ARWorldTrackingConfiguration.supportsSceneReconstruction(.meshWithClassification) {
            config.sceneReconstruction = .meshWithClassification
        }
        viewAR.session.run(config)
        timer = Timer.scheduledTimer(withTimeInterval: 0.35, repeats: true) { [weak self] _ in self?.scan() }
    }

    override func viewWillDisappear(_ animated: Bool) {
        timer?.invalidate()
        viewAR.session.pause()
        super.viewWillDisappear(animated)
    }

    @objc private func finish() { dismiss(animated: true, completion: onFinish) }

    private func reset() {
        placed = false
        content.isHidden = true
        guide.isHidden = false
        hint.text = "Apunta al marco y mueve el iPhone despacio."
        fallback.setTitle("Usar pared al centro", for: .normal)
    }

    private func scan() {
        guard !placed, let frame = viewAR.session.currentFrame, case .normal = frame.camera.trackingState else { return }
        var nearest = Float.infinity
        var candidate: SIMD3<Float>?
        var normal = SIMD3<Float>.zero
        let center = SIMD2<Float>(Float(viewAR.bounds.midX), Float(viewAR.bounds.midY))
        for plane in frame.anchors.compactMap({ $0 as? ARPlaneAnchor }) where plane.alignment == .vertical {
            guard case .window = plane.classification else { continue }
            let point = plane.transform * SIMD4<Float>(plane.center, 1)
            let projected = viewAR.projectPoint(SCNVector3(point.x, point.y, point.z))
            let delta = simd_distance(center, SIMD2<Float>(projected.x, projected.y))
            guard (0...1).contains(projected.z), delta < center.x * 0.85, delta < nearest else { continue }
            nearest = delta
            candidate = SIMD3<Float>(point.x,point.y,point.z)
            let axis = plane.transform.columns.1
            normal = SIMD3<Float>(axis.x,0,axis.z)
        }
        if let point = candidate { position(point, normal) }
    }

    private func position(_ point: SIMD3<Float>, _ axis: SIMD3<Float>) {
        guard simd_length(axis) > 0.1, let camera = viewAR.pointOfView else { return }
        var normal = simd_normalize(axis)
        if simd_dot(camera.simdWorldPosition - point, normal) < 0 { normal = -normal }
        content.eulerAngles = SCNVector3(0, atan2f(normal.x,normal.z), 0)
        content.simdPosition = point + normal * 0.025
        content.isHidden = false
        placed = true
        guide.isHidden = true
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        hint.text = "Arrastra la cortina para ajustarla."
        fallback.setTitle("Buscar otra ventana", for: .normal)
    }

    @objc private func action() {
        if placed { reset(); return }
        let center = CGPoint(x: viewAR.bounds.midX, y: viewAR.bounds.midY)
        guard let query = viewAR.raycastQuery(from: center, allowing: .existingPlaneInfinite, alignment: .vertical),
              let hit = viewAR.session.raycast(query).first else {
            hint.text = "Aún no se detecta la pared. Encuadra también el marco."
            return
        }
        let p = hit.worldTransform.columns.3, n = hit.worldTransform.columns.1
        position(SIMD3<Float>(p.x,p.y,p.z), SIMD3<Float>(n.x,0,n.z))
    }

    @objc private func dragCurtain(_ gesture: UIPanGestureRecognizer) {
        guard placed else { return }
        let touch = gesture.location(in: viewAR)
        defer { lastTouch = touch }
        guard gesture.state == .changed else { return }
        // The local X-Y plane stays parallel to the window regardless of camera angle.
        var plane = content.simdWorldTransform
        let y = plane.columns.1
        plane.columns.1 = plane.columns.2
        plane.columns.2 = -y
        guard let start = viewAR.unprojectPoint(lastTouch, ontoPlane: plane),
              let end = viewAR.unprojectPoint(touch, ontoPlane: plane),
              simd_distance(start,end) < 1 else { return }
        content.simdPosition += end - start
    }
}
