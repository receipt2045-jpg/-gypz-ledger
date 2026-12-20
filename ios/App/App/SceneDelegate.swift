import UIKit
import Capacitor
import AuthenticationServices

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
    private let bridge = MainBridgeViewController()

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

/// 앱에만 있는 기능(WebAuth)을 웹 화면에서 부를 수 있게 등록한다.
class MainBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WebAuthPlugin())
    }
}

/// 로그인 전용 창 (2026-12-21, 카카오 로그인).
/// 아이폰이 주는 로그인 창(ASWebAuthenticationSession)으로 주소를 열고, 앱 주소(moabuli://…)로 돌아오면
/// 창을 저절로 닫고 그 주소를 웹 화면에 돌려준다. 보통 사파리 화면은 사람이 누르지 않으면 앱으로 넘어가지 못했다.
/// 쓰는 곳: src/lib/kakaoLogin.ts
@objc(WebAuthPlugin)
class WebAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    let identifier = "WebAuthPlugin"
    let jsName = "WebAuth"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise)
    ]
    private var session: ASWebAuthenticationSession?

    @objc func start(_ call: CAPPluginCall) {
        guard let text = call.getString("url"), let url = URL(string: text), url.scheme == "https",
              let scheme = call.getString("scheme"), !scheme.isEmpty else {
            call.reject("url(https)과 scheme이 있어야 해요")
            return
        }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callback, error in
                self?.session = nil
                if let callback = callback {
                    call.resolve(["url": callback.absoluteString])
                } else if let error = error as? ASWebAuthenticationSessionError, error.code == .canceledLogin {
                    call.resolve(["cancelled": true])
                } else {
                    call.reject(error?.localizedDescription ?? "로그인 창을 열지 못했어요")
                }
            }
            session.presentationContextProvider = self
            // 사파리에 이미 카카오 로그인이 돼 있으면 그대로 쓴다
            session.prefersEphemeralWebBrowserSession = false
            self.session = session
            if !session.start() {
                self.session = nil
                call.reject("로그인 창을 열지 못했어요")
            }
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
