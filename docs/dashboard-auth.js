
// ==========================================
// RETAILIQ - DASHBOARD AUTHENTICATION
// ==========================================

(() => {

    // 1. Supabase configuration

    const SUPABASE_URL =
        "https://xhteefswyfgipgioxzax.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_QjHgT-YubDVIeHM77-2t7Q_32o6GC8O";

    const supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );


    // ==========================================
    // 1.1 ACCESS TOKEN FOR BACKEND AUTHORIZATION
    // ==========================================

    window.getAccessToken = async function () {

        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error || !data.session) {

            throw new Error(
                "Session expired. Please log in again."
            );

        }

        return data.session.access_token;

    };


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


    // 2. Redirect to login page

    function redirectToLogin() {

        document.body.style.visibility = "hidden";

        window.location.replace(loginURL);

    }


    // 3. Load existing dashboard JavaScript

    function loadDashboardScript() {

        return new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = "script.js";

            script.onload = resolve;

            script.onerror = () => {

                script.remove();

                reject(
                    new Error("Unable to load dashboard script.")
                );

            };

            document.body.appendChild(script);

        });

    }


    // 4. Verify user authentication

    async function verifyAuthentication() {

        console.log("Checking user authentication...");

        try {

            const { data, error } =
                await supabaseClient.auth.getUser();

            if (error || !data.user) {

                console.log("No verified user found.");

                redirectToLogin();

                return;

            }

            // Display logged-in user's email

            loggedInUser.textContent =
                data.user.email || "Authenticated user";

            console.log("User authentication successful.");

            // Load the existing dashboard functionality

            await loadDashboardScript();

            // Display the dashboard

            document.body.style.visibility = "visible";

            console.log("Dashboard loaded successfully.");

        } catch (error) {

            console.error(
                "Dashboard initialization failed:",
                error
            );

            alert(
                "Unable to initialize dashboard. Please try again."
            );

            redirectToLogin();

        }

    }


    // 5. Logout functionality

    logoutBtn.addEventListener("click", async () => {

        logoutBtn.disabled = true;

        logoutBtn.textContent = "Logging out...";

        logoutMessage.textContent = "";

        try {

            const { error } =
                await supabaseClient.auth.signOut({
                    scope: "local"
                });

            if (error) {

                throw error;

            }

            console.log("User logged out successfully.");

            redirectToLogin();

        } catch (error) {

            console.error("Logout failed:", error);

            logoutMessage.textContent =
                "Logout failed. Please try again.";

            logoutMessage.style.color = "#f87171";

            logoutBtn.disabled = false;

            logoutBtn.textContent = "Logout";

        }

    });


    // 6. Monitor authentication changes

    supabaseClient.auth.onAuthStateChange(
        (event, session) => {

            if (event === "SIGNED_OUT") {

                console.log("User session ended.");

                redirectToLogin();

            }

        }
    );


    // 7. Prevent cached dashboard access after logout

    window.addEventListener("pageshow", event => {

        if (event.persisted) {

            document.body.style.visibility = "hidden";

            window.location.reload();

        }

    });


    // 8. Initialize authentication

    verifyAuthentication();

})();
