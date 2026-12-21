#if targetEnvironment(simulator)
    @objc func qaFrame(_ call: CAPPluginCall) {
        let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("frame.json")
        let report = call.getString("data") ?? "{}"
        DispatchQueue.global().async {
            do {
                try report.write(to: url, atomically: true, encoding: .utf8)
                for _ in 0..<1200 {
                    if !FileManager.default.fileExists(atPath: url.path) { break }
                    Thread.sleep(forTimeInterval: 0.1)
                }
                call.resolve()
            } catch { call.reject("QA marker failed") }
        }
    }
#endif
