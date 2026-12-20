import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = SafeTopViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// 웹 화면을 시계·다이내믹 아일랜드 아래에서 시작하게 감싼다 (2026-12-20).
/// 아래쪽은 화면 끝까지 두고, 홈 막대 자리는 웹 쪽 env(safe-area-inset-bottom)이 띄운다(탭 막대).
class SafeTopViewController: UIViewController {
    private let bridge = CAPBridgeViewController()

    override func viewDidLoad() {
        super.viewDidLoad()
        // capacitor.config.ts의 ios.backgroundColor와 같은 색
        view.backgroundColor = UIColor(red: 0xF2 / 255, green: 0xF4 / 255, blue: 0xF6 / 255, alpha: 1)
        addChild(bridge)
        bridge.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bridge.view)
        NSLayoutConstraint.activate([
            bridge.view.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            bridge.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            bridge.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bridge.view.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        bridge.didMove(toParent: self)
    }

    override var childForStatusBarStyle: UIViewController? { bridge }
    override var childForStatusBarHidden: UIViewController? { bridge }
    override var childForHomeIndicatorAutoHidden: UIViewController? { bridge }
}
