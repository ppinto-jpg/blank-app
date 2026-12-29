// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "PistaCore",
    platforms: [.iOS(.v17), .macOS(.v13)],
    products: [.library(name: "PistaCore", targets: ["PistaCore"])],
    targets: [
        .systemLibrary(name: "CSQLite"),
        .target(name: "PistaCore", dependencies: ["CSQLite"]),
        .testTarget(name: "PistaCoreTests", dependencies: ["PistaCore"]),
    ]
)
