import CoreLocation

/// GPS para los entrenamientos. A diferencia del de la página, sigue con la pantalla apagada.
final class Location: NSObject, CLLocationManagerDelegate {
    var emit: ([String: Any]) -> Void = { _ in }
    private let manager = CLLocationManager()
    private var active = false

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.activityType = .fitness
        manager.pausesLocationUpdatesAutomatically = false
    }

    func start() {
        active = true
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() } else { begin() }
    }

    func stop() {
        active = false
        manager.stopUpdatingLocation()
        manager.allowsBackgroundLocationUpdates = false
    }

    private func begin() {
        guard active else { return }
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            manager.allowsBackgroundLocationUpdates = true
            manager.showsBackgroundLocationIndicator = true
            manager.startUpdatingLocation()
        case .denied, .restricted: emit(["type": "gpsError", "code": 1])
        default: break
        }
    }

    func locationManagerDidChangeAuthorization(_: CLLocationManager) { begin() }

    func locationManager(_: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for x in locations where x.horizontalAccuracy >= 0 {
            emit(["type": "gps", "t": x.timestamp.timeIntervalSince1970 * 1000, "lat": x.coordinate.latitude, "lon": x.coordinate.longitude,
                  "alt": x.verticalAccuracy > 0 ? x.altitude as Any : NSNull(), "accuracy": x.horizontalAccuracy])
        }
    }

    func locationManager(_: CLLocationManager, didFailWithError error: Error) {
        if (error as? CLError)?.code == .denied { emit(["type": "gpsError", "code": 1]) }
    }
}
