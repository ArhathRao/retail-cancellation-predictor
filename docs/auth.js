const API_BASE = "https://retail-cancellation-predictor.onrender.com";

const TOKEN_KEY = "retailiq_access_token";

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

// Create full name input for registration
const nameGroup = document.createElement("div");
nameGroup.style.marginBottom = "16px";
nameGroup.hidden = true;

const nameLabel = document.createElement("label");
nameLabel.textContent = "Full Name";
nameLabel.htmlFor = "fullName";

const nameInput = document.createElement("input");
nameInput.type = "text";
nameInput.id = "fullName";
nameInput.placeholder = "Enter your full name";
nameInput.autocomplete = "name";
nameInput.maxLength = 100;
nameInput.disabled = true;

nameInput.style.width = "100%";
nameInput.style.boxSizing = "border-box";

nameGroup.appendChild(nameLabel);
nameGroup.appendChild(nameInput);

authForm.prepend(nameGroup);

// Dashboard URL
const dashboardURL = new URL(
    "index.html",
    window.location.href
).href;

// Display messages
function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success
        ? "#4ade80"
        : "#f87171";
}

// Send request to FastAPI
async function apiRequest(path, options = {}) {

    const controller = new AbortController();

    const timeout = setTimeout(
        () => controller.abort(),
        120000
    );

    try {

        const response = await fetch(
            API_BASE + path,
            {
                ...options,
                signal: controller.signal,
                cache: "no-store",
                redirect: "error"
            }
        );

        const data = await response.json().catch(
            () => ({})
        );

        if (!response.ok) {

            let errorMessage =
                data.detail || "Request failed.";

            if (response.status === 503) {
                errorMessage =
                    "Database temporarily unavailable. Please try again.";
            }

            if (Array.isArray(errorMessage)) {
                errorMessage = errorMessage
                    .map(item => item.msg)
                    .join(", ");
            }

            const error = new Error(errorMessage);
            error.status = response.status;

            throw error;
        }

        return data;

    } catch (error) {

        if (error.name === "AbortError") {
            throw new Error(
                "Server response timed out. Please try again."
            );
        }

        if (error instanceof TypeError) {
            throw new Error(
                "Unable to connect to the server."
            );
        }

        throw error;

    } finally {

        clearTimeout(timeout);
    }
}

// Show or hide password
showPassword.addEventListener("change", () => {

    passwordInput.type = showPassword.checked
        ? "text"
        : "password";
});

// Change authentication mode
function setMode(registerMode) {

    isRegister = registerMode;

    message.textContent = "";

    nameGroup.hidden = !isRegister;
    nameInput.disabled = !isRegister;
    nameInput.required = isRegister;

    passwordInput.minLength = isRegister ? 12 : 1;
    passwordInput.maxLength = 128;

    if (isRegister) {

        formTitle.textContent =
            "Create your account";

        formDescription.textContent =
            "Register to access the RetailIQ platform.";

        submitBtn.textContent = "Create Account";

        switchText.textContent =
            "Already have an account?";

        switchBtn.textContent = "Sign In";

        passwordInput.autocomplete = "new-password";

    } else {

        formTitle.textContent = "Welcome back";

        formDescription.textContent =
            "Sign in to access your retail dashboard.";

        submitBtn.textContent = "Sign In";

        switchText.textContent =
            "Don't have an account?";

        switchBtn.textContent = "Register";

        passwordInput.autocomplete = "current-password";
    }
}

// Switch between login and registration
switchBtn.addEventListener("click", () => {

    setMode(!isRegister);
});

// Handle login and registration
authForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const fullName = nameInput.value.trim();

    if (isRegister && !fullName) {

        showMessage("Please enter your full name.");
        return;
    }

    if (isRegister && password.length < 12) {

        showMessage(
            "Password must contain at least 12 characters."
        );

        return;
    }

    submitBtn.disabled = true;
    switchBtn.disabled = true;

    submitBtn.textContent = "Please wait...";
    message.textContent = "";

    try {

        if (isRegister) {

            console.log("Registering new user...");

            const data = await apiRequest(
                "/register",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        full_name: fullName,
                        email: email,
                        password: password
                    })
                }
            );

            if (data.status !== "success") {
                throw new Error("Registration failed.");
            }

            console.log("Registration successful.");

            authForm.reset();
            setMode(false);

            passwordInput.type = "password";
            emailInput.value = email;

            showMessage(
                "Account created successfully! Please sign in.",
                true
            );

        } else {

            console.log("Authenticating user...");

            const data = await apiRequest(
                "/login",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        email: email,
                        password: password
                    })
                }
            );

            if (
                data.status !== "success" ||
                typeof data.access_token !== "string" ||
                !data.access_token
            ) {
                throw new Error("Invalid login response.");
            }

            // Store JWT for the current browser session
            sessionStorage.setItem(
                TOKEN_KEY,
                data.access_token
            );

            console.log("Login successful.");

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

// Check existing login session
async function checkSession() {

    const token = sessionStorage.getItem(TOKEN_KEY);

    if (!token) {
        return;
    }

    submitBtn.disabled = true;
    switchBtn.disabled = true;

    try {

        await apiRequest(
            "/me",
            {
                method: "GET",

                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        window.location.replace(dashboardURL);

    } catch (error) {

        if (error.status === 401) {

            sessionStorage.removeItem(TOKEN_KEY);

            showMessage(
                "Session expired. Please sign in again."
            );

        } else {

            showMessage(error.message);
        }

    } finally {

        submitBtn.disabled = false;
        switchBtn.disabled = false;
    }
}

// Initialize authentication page
setMode(false);

checkSession();

console.log("RetailIQ FastAPI authentication initialized.");
