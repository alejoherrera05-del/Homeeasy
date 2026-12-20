import XCTest

final class NotificationTests: XCTestCase {
    func shot(_ name: String) {
        let item = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        item.name = name
        item.lifetime = .keepAlways
        add(item)
    }

    func testNotification() {
        let app = XCUIApplication()
        app.launch()
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let allow = springboard.buttons["Allow"]
        guard allow.waitForExistence(timeout: 95) else {
            shot("estado")
            XCTFail("No apareció el permiso de notificaciones.")
            return
        }
        shot("permiso")
        allow.tap()
        for (name, term) in [("pedido", "orden de pedido"), ("abono", "registró un abono"), ("cotizacion", "creó una cotización")] {
            let banner = springboard.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", term)).firstMatch
            let visible = banner.waitForExistence(timeout: 19)
            if visible { Thread.sleep(forTimeInterval: 0.7) }
            shot(name)
            XCTAssertTrue(visible, "No apareció el aviso de " + name)
        }
        sleep(3)
        XCUIDevice.shared.press(.home)
        if !app.wait(for: .runningBackground, timeout: 2), app.state == .runningForeground {
            XCUIDevice.shared.press(.home)
        }
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 12) || app.state == .runningBackgroundSuspended)
        let body = springboard.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Visita técnica")).firstMatch
        let shown = body.waitForExistence(timeout: 65)
        if shown { Thread.sleep(forTimeInterval: 1.1) }
        shot("visita")
        XCTAssertTrue(shown)
    }
}
