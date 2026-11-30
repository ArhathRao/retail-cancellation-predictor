
const SUPABASE_URL = "https://xhteefswyfgipgioxzax.supabase.co";

const SUPABASE_KEY = "sb_publishable_QjHgT-YubDVIeHM77-2t7Q_32o6GC8O";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// Get HTML elements
const authForm = document.getElementById("authForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const showPassword = document.getElementById("showPassword");
const submitBtn = document.getElementById("submitBtn");
const switchBtn = document.getElementById("switchBtn");
const switchText = document.getElementById("switchText");
const formTitle = document.getElementById("formTitle");
const formDescription = document.getElementById("formDescription");
const message = document.getElementById("message");

let isRegister = false;

// Dashboard URL
const dashboardURL = new URL(
    "index.html",
    window.location.href
).href;

// Display messages
function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "#4ade80" : "#f87171";
}

// Show or hide password
showPassword.addEventListener("change", () => {
    passwordInput.type = showPassword.checked
        ? "text"
        : "password";
});

// Switch between login and registration
switchBtn.addEventListener("click", () => {
    isRegister = !isRegister;
    message.textContent = "";

    if (isRegister) {
        formTitle.textContent = "Create your account";

        formDescription.textContent =
            "Register to access the RetailIQ platform.";

        submitBtn.textContent = "Create Account";
        switchText.textContent = "Already have an account?";
        switchBtn.textContent = "Sign In";
        passwordInput.autocomplete = "new-password";

    } else {
        formTitle.textContent = "Welcome back";

        formDescription.textContent =
            "Sign in to access your retail dashboard.";

        submitBtn.textContent = "Sign In";
        switchText.textContent = "Don't have an account?";
        switchBtn.textContent = "Register";
        passwordInput.autocomplete = "current-password";
    }
});

// Handle login and registration
authForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    submitBtn.disabled = true;
    switchBtn.disabled = true;
    submitBtn.textContent = "Please wait...";
    message.textContent = "";

    try {
        if (isRegister) {

            // Register a new user
            const { data, error } =
                await supabaseClient.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        emailRedirectTo:
                            new URL(
                                "login.html",
                                window.location.href
                            ).href
                    }
                });

            if (error) throw error;

            if (data.session) {
                window.location.replace(dashboardURL);
            } else {
                showMessage(
                    "Check your email to confirm your account.",
                    true
                );

                authForm.reset();
            }

        } else {

            // Login existing user
            const { error } =
                await supabaseClient.auth.signInWithPassword({
                    email: email,
                    password: password
                });

            if (error) throw error;

            showMessage("Login successful!", true);

            window.location.replace(dashboardURL);
        }

    } catch (error) {
        showMessage(error.message);

    } finally {
        submitBtn.disabled = false;
        switchBtn.disabled = false;

        submitBtn.textContent = isRegister
            ? "Create Account"
            : "Sign In";
    }
});

// Redirect users who are already logged in
async function checkSession() {
    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error) {
        showMessage(error.message);
        return;
    }

    if (data.session) {
        window.location.replace(dashboardURL);
    }
}

checkSession();
