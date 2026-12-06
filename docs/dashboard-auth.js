// ==========================================
// RETAILIQ - DASHBOARD AUTHENTICATION
// ==========================================

(() => {

    // 1. FastAPI configuration

    const API_BASE =
        "https://retail-cancellation-predictor.onrender.com";

    const TOKEN_KEY = "retailiq_access_token";

    const loginURL = new URL(
        "login.html",
        window.location.href
    ).href;

    const loggedInUser =
        document.getElementById("loggedInUser");

    const logoutBtn =
        document.getElementById("logoutBtn");

    const logoutMessage =
        document.getElementById("logoutMessage");


    // ==========================================
    // 2. Redirect to login
    // ==========================================

    function redirectToLogin() {

        document.body.style.visibility = "hidden";

        window.location.replace(loginURL);

    }


    // ==========================================
    // 3. Clear expired or invalid session
    // ==========================================

    window.handleSessionExpired = function () {

        sessionStorage.removeItem(TOKEN_KEY);

        redirectToLogin();

    };


    // ==========================================
    // 4. Access token for backend authorization
    // ==========================================

    window.getAccessToken = async function () {

        const token = sessionStorage.getItem(TOKEN_KEY);

        if (!token) {

            window.handleSessionExpired();

            throw new Error(
                "Session expired. Please log in again."
            );

        }

        return token;

    };


    // ==========================================
    // 5. Verify user with FastAPI
    // ==========================================

    async function getCurrentUser() {

        const token = await window.getAccessToken();

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(),
            120000
        );

        try {

            const response = await fetch(
                API_BASE + "/me",
                {
                    method: "GET",

                    headers: {
                        "Authorization": `Bearer ${token}`
                    },

                    signal: controller.signal,
                    cache: "no-store",
                    redirect: "error"
                }
            );

            if (response.status === 401) {

                window.handleSessionExpired();

                return null;

            }

            if (response.status === 503) {

                throw new Error(
                    "MySQL database temporarily unavailable."
                );

            }

            if (!response.ok) {

                throw new Error(
                    "Authentication check failed. HTTP " +
                    response.status
                );

            }

            const user = await response.json();

            if (!user.user_id || !user.email) {

                throw new Error(
                    "Invalid user response from backend."
                );

            }

            return user;

        } finally {

            clearTimeout(timeout);

        }

    }


    // ==========================================
    // 6. Load existing dashboard JavaScript
    // ==========================================

    function loadDashboardScript() {

        return new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = "script.js";

            script.onload = resolve;

            script.onerror = () => {

                script.remove();

                reject(
                    new Error(
                        "Unable to load dashboard script."
                    )
                );

            };

            document.body.appendChild(script);

        });

    }


    // ==========================================
    // 7. Display connection error safely
    // ==========================================

    function showInitializationError(error) {

        const panel = document.createElement("div");

        panel.style.cssText = `
            position: fixed;
            inset: 0;
            background: #0f172a;
            color: white;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 16px;
            padding: 24px;
            text-align: center;
            z-index: 99999;
            visibility: visible;
        `;

        const heading = document.createElement("h2");

        heading.textContent =
            "Unable to initialize dashboard";

        const description = document.createElement("p");

        description.textContent = error.message;

        const retryBtn = document.createElement("button");

        retryBtn.textContent = "Try Again";

        retryBtn.style.cssText = `
            padding: 12px 24px;
            border: none;
            border-radius: 8px;
            background: #2563eb;
            color: white;
            cursor: pointer;
        `;

        retryBtn.addEventListener("click", () => {

            window.location.reload();

        });

        const backBtn = document.createElement("button");

        backBtn.textContent = "Return to Login";

        backBtn.style.cssText = `
            padding: 12px 24px;
            border: 1px solid #64748b;
            border-radius: 8px;
            background: transparent;
            color: white;
            cursor: pointer;
        `;

        backBtn.addEventListener("click", () => {

            sessionStorage.removeItem(TOKEN_KEY);

            redirectToLogin();

        });

        panel.appendChild(heading);
        panel.appendChild(description);
        panel.appendChild(retryBtn);
        panel.appendChild(backBtn);

        document.body.appendChild(panel);

    }


    // ==========================================
    // 8. Verify authentication
    // ==========================================

    async function verifyAuthentication() {

        console.log("Checking user authentication...");

        document.body.style.visibility = "hidden";

        const token = sessionStorage.getItem(TOKEN_KEY);

        if (!token) {

            console.log("No active login session.");

            redirectToLogin();

            return;

        }

        try {

            const user = await getCurrentUser();

            if (!user) {

                return;

            }

            // Display authenticated user's email

            loggedInUser.textContent =
                user.email || "Authenticated user";

            // Make verified user details available

            window.currentUser = user;

            console.log(
                "User authentication successful."
            );

            console.log(
                "User ID:", user.user_id
            );

            console.log(
                "User role:", user.role
            );

            // Load dashboard functionality

            await loadDashboardScript();

            // Display dashboard

            document.body.style.visibility = "visible";

            console.log(
                "Dashboard loaded successfully."
            );

        } catch (error) {

            console.error(
                "Dashboard initialization failed:",
                error.message
            );

            showInitializationError(error);

        }

    }


    // ==========================================
    // 9. Logout functionality
    // ==========================================

    logoutBtn.addEventListener("click", () => {

        logoutBtn.disabled = true;

        logoutBtn.textContent = "Logging out...";

        logoutMessage.textContent = "";

        // Remove JWT from browser session

        sessionStorage.removeItem(TOKEN_KEY);

        window.currentUser = null;

        console.log("User logged out successfully.");

        redirectToLogin();

    });


    // ==========================================
    // 10. Prevent cached dashboard access
    // ==========================================

    window.addEventListener("pageshow", event => {

        if (event.persisted) {

            document.body.style.visibility = "hidden";

            window.location.reload();

        }

    });


    // ==========================================
    // 11. Initialize authentication
    // ==========================================

    verifyAuthentication();

})();
