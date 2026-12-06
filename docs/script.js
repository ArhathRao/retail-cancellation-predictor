
// ==========================================
// RETAILIQ - MYSQL CLOUD EDITION
// ==========================================

// 1. API configuration

const DEFAULT_API =
    "https://retail-cancellation-predictor.onrender.com/predict";

let API_URL = DEFAULT_API;

let history = [];
let customers = [];

let predictionInProgress = false;
let sessionResultDisplayed = false;
let historyLoaded = false;
let historyError = "";
let refreshPromise = null;
let connectionState = "loading";
let connectionCheck = null;

let editingCustomerId = null;
let customerBusy = false;
let historyDeleting = false;

const $ = id => document.getElementById(id);

const riskColors = {
    "Low": "#22c55e",
    "Moderate": "#E8A33D",
    "High": "#f97316",
    "Very High": "#ef4444"
};

const pageNames = {
    dashboard: "Dashboard",
    prediction: "Risk Prediction",
    customers: "Customer Management",
    analytics: "Analytics",
    history: "Prediction History",
    settings: "API Settings"
};

const currencyFormatter = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP"
});


// ==========================================
// 2. AUTHENTICATED API REQUEST HELPER
// ==========================================

function getEndpoint(path) {
    return new URL(path, DEFAULT_API).href;
}

async function apiRequest(url, options = {}) {

    const requestURL = new URL(url, DEFAULT_API);

    if (requestURL.origin !== new URL(DEFAULT_API).origin) {
        throw new Error("Untrusted API endpoint.");
    }

    const token = await window.getAccessToken();

    const headers = new Headers(options.headers || {});

    headers.set("Authorization", `Bearer ${token}`);

    const controller = new AbortController();

    const timeout = setTimeout(
        () => controller.abort(),
        120000
    );

    try {

        const response = await fetch(requestURL.href, {
            ...options,
            headers: headers,
            signal: controller.signal,
            cache: "no-store",
            redirect: "error"
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401) {

            window.handleSessionExpired();

            throw new Error(
                "Session expired. Please log in again."
            );
        }

        if (!response.ok) {

            let detail = data.detail ||
                "API returned HTTP " + response.status;

            if (Array.isArray(detail)) {
                detail = detail
                    .map(item => item.msg)
                    .join(", ");
            }

            if (response.status === 503) {
                detail =
                    "MySQL database temporarily unavailable. Please try again.";
            }

            const error = new Error(detail);

            error.status = response.status;

            throw error;
        }

        return data;

    } finally {

        clearTimeout(timeout);
    }
}


// ==========================================
// 3. CREATE CUSTOMER MANAGEMENT INTERFACE
// ==========================================

function initializeCustomerInterface() {

    const nav = document.querySelector(".sidebar nav");

    const customerNav = document.createElement("button");

    customerNav.className = "nav-btn";
    customerNav.dataset.page = "customers";

    customerNav.innerHTML = `
        <svg class="line-icon"
             xmlns="http://www.w3.org/2000/svg"
             viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="1.5"
             stroke-linecap="round"
             stroke-linejoin="round"
             aria-hidden="true">
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 21v-2a8 8 0 0 1 16 0v2"/>
        </svg>
        <span>Customers</span>
    `;

    nav.insertBefore(
        customerNav,
        nav.querySelector('[data-page="analytics"]')
    );

    const customerPage = document.createElement("section");

    customerPage.id = "customers";
    customerPage.className = "page";

    customerPage.innerHTML = `

        <div class="section-panel">

            <h3 id="customerFormTitle">
                Add Customer
            </h3>

            <p>
                Manage customer records stored securely
                under your account.
            </p>

            <form id="customerForm">

                <label for="customerName">
                    Customer Name
                </label>

                <input type="text"
                       id="customerName"
                       maxlength="150"
                       placeholder="Enter customer name"
                       required>

                <label for="customerCountry">
                    Country
                </label>

                <input type="text"
                       id="customerCountry"
                       maxlength="100"
                       placeholder="Example: United Kingdom">

                <button type="submit"
                        class="primary"
                        id="saveCustomerBtn">
                    Add Customer
                </button>

                <button type="button"
                        class="secondary"
                        id="cancelCustomerEdit"
                        hidden>
                    Cancel Edit
                </button>

            </form>

            <p id="customerMessage"
               role="status"
               aria-live="polite">
            </p>

        </div>

        <div class="section-panel"
             style="margin-top:20px;">

            <div class="section-heading">

                <h3>Registered Customers</h3>

                <button type="button"
                        class="secondary"
                        id="refreshCustomersBtn">
                    Refresh
                </button>

            </div>

            <div class="table-container">

                <table>

                    <thead>

                        <tr>
                            <th>ID</th>
                            <th>Customer Name</th>
                            <th>Country</th>
                            <th>Actions</th>
                        </tr>

                    </thead>

                    <tbody id="customerTableBody"></tbody>

                </table>

            </div>

        </div>
    `;

    $("analytics").before(customerPage);

    // Add optional customer selection to prediction form

    const customerGroup = document.createElement("div");

    customerGroup.innerHTML = `

        <label for="selectedCustomer">
            Select Customer (Optional)
        </label>

        <select id="selectedCustomer"
                style="
                    width:100%;
                    padding:12px;
                    margin-bottom:16px;
                    background:#17181a;
                    color:#ffffff;
                    border:1px solid #36383b;
                    border-radius:8px;
                ">

            <option value="">
                No customer selected
            </option>

        </select>
    `;

    $("predictionForm").prepend(customerGroup);

    // Add customer and action columns to history

    const historyHeader =
        $("history").querySelector("thead tr");

    const customerHeader = document.createElement("th");
    customerHeader.textContent = "Customer ID";

    const actionHeader = document.createElement("th");
    actionHeader.textContent = "Actions";

    historyHeader.append(
        customerHeader,
        actionHeader
    );

    $("customerForm").addEventListener(
        "submit",
        saveCustomer
    );

    $("cancelCustomerEdit").addEventListener(
        "click",
        resetCustomerForm
    );

    $("refreshCustomersBtn").addEventListener(
        "click",
        loadCustomers
    );
}


// ==========================================
// 4. NAVIGATION
// ==========================================

function showPage(page) {

    if (!$(page) || !pageNames[page]) return;

    document.querySelectorAll(".page")
        .forEach(section => {
            section.classList.remove("active");
        });

    document.querySelectorAll(".nav-btn")
        .forEach(button => {

            button.classList.toggle(
                "active",
                button.dataset.page === page
            );
        });

    $(page).classList.add("active");

    $("predictionWorkspace").hidden =
        !["dashboard", "prediction"].includes(page);

    $("pageTitle").textContent = pageNames[page];

    updateDashboard();
    updateHistory();
    updateAnalytics();

    if (["dashboard", "history", "analytics"].includes(page)) {
        loadCloudHistory();
    }

    if (["customers", "prediction", "dashboard"].includes(page)) {
        loadCustomers();
    }
}


// ==========================================
// 5. CUSTOMER MANAGEMENT
// ==========================================

function showCustomerMessage(text, success = false) {

    $("customerMessage").textContent = text;

    $("customerMessage").style.color =
        success ? "#4ade80" : "#f87171";
}

async function loadCustomers() {

    try {

        const response = await apiRequest(
            getEndpoint("/customers")
        );

        if (
            response.status !== "success" ||
            !Array.isArray(response.customers)
        ) {
            throw new Error("Invalid customer response.");
        }

        customers = response.customers;

        renderCustomers();
        updateCustomerDropdown();

        console.log(
            "Customers loaded:",
            customers.length
        );

        return true;

    } catch (error) {

        showCustomerMessage(
            "Unable to load customers: " + error.message
        );

        return false;
    }
}

function updateCustomerDropdown() {

    const select = $("selectedCustomer");

    const previousValue = select.value;

    select.replaceChildren();

    const defaultOption = document.createElement("option");

    defaultOption.value = "";
    defaultOption.textContent = "No customer selected";

    select.appendChild(defaultOption);

    customers.forEach(customer => {

        const option = document.createElement("option");

        option.value = customer.customer_id;

        option.textContent =
            customer.customer_name +
            " (#" + customer.customer_id + ")";

        select.appendChild(option);
    });

    if (
        customers.some(customer =>
            String(customer.customer_id) === previousValue
        )
    ) {
        select.value = previousValue;
    }
}

function renderCustomers() {

    const tbody = $("customerTableBody");

    tbody.replaceChildren();

    if (customers.length === 0) {

        const row = tbody.insertRow();

        const cell = row.insertCell();

        cell.colSpan = 4;

        cell.textContent =
            "No customers registered yet.";

        return;
    }

    customers.forEach(customer => {

        const row = tbody.insertRow();

        const values = [
            customer.customer_id,
            customer.customer_name,
            customer.country || "Not specified"
        ];

        values.forEach(value => {

            row.insertCell().textContent = value;
        });

        const actionCell = row.insertCell();

        const editBtn = document.createElement("button");

        editBtn.type = "button";
        editBtn.className = "secondary";
        editBtn.textContent = "Edit";
        editBtn.disabled = customerBusy;

        editBtn.addEventListener("click", () => {
            editCustomer(customer.customer_id);
        });

        const deleteBtn = document.createElement("button");

        deleteBtn.type = "button";
        deleteBtn.className = "secondary";
        deleteBtn.textContent = "Delete";
        deleteBtn.style.color = "#f87171";
        deleteBtn.style.marginLeft = "8px";
        deleteBtn.disabled = customerBusy;

        deleteBtn.addEventListener("click", () => {
            deleteCustomer(customer.customer_id);
        });

        actionCell.append(editBtn, deleteBtn);
    });
}

function setCustomerBusy(busy) {

    customerBusy = busy;

    $("saveCustomerBtn").disabled = busy;
    $("cancelCustomerEdit").disabled = busy;
    $("refreshCustomersBtn").disabled = busy;

    $("customerName").disabled = busy;
    $("customerCountry").disabled = busy;

    renderCustomers();
}

async function saveCustomer(event) {

    event.preventDefault();

    if (customerBusy) return;

    const name = $("customerName").value.trim();

    const country = $("customerCountry").value.trim();

    if (!name) {

        showCustomerMessage(
            "Please enter a customer name."
        );

        return;
    }

    const data = {
        customer_name: name,
        country: country || null
    };

    const isEditing = editingCustomerId !== null;

    const endpoint = isEditing
        ? `/customers/${editingCustomerId}`
        : "/customers";

    setCustomerBusy(true);

    try {

        const response = await apiRequest(
            getEndpoint(endpoint),
            {
                method: isEditing ? "PUT" : "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
            }
        );

        if (response.status !== "success") {
            throw new Error("Customer operation failed.");
        }

        resetCustomerForm();

        const refreshed = await loadCustomers();

        showCustomerMessage(
            refreshed
                ? response.message
                : response.message + ". List refresh failed.",
            refreshed
        );

    } catch (error) {

        showCustomerMessage(error.message);

    } finally {

        setCustomerBusy(false);
    }
}

function editCustomer(customerId) {

    if (customerBusy) return;

    const customer = customers.find(
        item => item.customer_id === customerId
    );

    if (!customer) return;

    editingCustomerId = customerId;

    $("customerName").value =
        customer.customer_name;

    $("customerCountry").value =
        customer.country || "";

    $("customerFormTitle").textContent =
        "Edit Customer";

    $("saveCustomerBtn").textContent =
        "Update Customer";

    $("cancelCustomerEdit").hidden = false;

    $("customerMessage").textContent = "";

    $("customerName").focus();
}

function resetCustomerForm() {

    editingCustomerId = null;

    $("customerForm").reset();

    $("customerFormTitle").textContent =
        "Add Customer";

    $("saveCustomerBtn").textContent =
        "Add Customer";

    $("cancelCustomerEdit").hidden = true;
}

async function deleteCustomer(customerId) {

    if (customerBusy) return;

    const confirmed = confirm(
        "Delete this customer permanently?"
    );

    if (!confirmed) return;

    setCustomerBusy(true);

    try {

        const response = await apiRequest(
            getEndpoint(`/customers/${customerId}`),
            {
                method: "DELETE"
            }
        );

        if (response.status !== "success") {
            throw new Error("Customer deletion failed.");
        }

        if (editingCustomerId === customerId) {
            resetCustomerForm();
        }

        const refreshed = await loadCustomers();

        showCustomerMessage(
            refreshed
                ? "Customer deleted successfully."
                : "Customer deleted, but list refresh failed.",
            refreshed
        );

    } catch (error) {

        if (error.status === 409) {

            showCustomerMessage(
                "This customer has linked predictions. " +
                "Delete those predictions before deleting the customer."
            );

        } else {

            showCustomerMessage(error.message);
        }

    } finally {

        setCustomerBusy(false);
    }
}


// ==========================================
// 6. LOAD SAMPLE CUSTOMER
// ==========================================

function loadSample() {

    $("purchase").value = 2500;
    $("cancellations").value = 2;
    $("recency").value = 15;
    $("invoices").value = 10;

    $("selectedCustomer").value = "";

    console.log("Sample customer details loaded.");
}


// ==========================================
// 7. LOAD MYSQL PREDICTION HISTORY
// ==========================================

async function loadCloudHistory() {

    if (refreshPromise) {
        return refreshPromise;
    }

    if (connectionState !== "connected") {
        setConnectionStatus("loading");
    }

    refreshPromise = (async () => {

        try {

            let records = [];
            let offset = 0;
            let total = null;

            const limit = 100;

            while (total === null || offset < total) {

                const response = await apiRequest(
                    getEndpoint(
                        `/history?limit=${limit}&offset=${offset}`
                    )
                );

                if (
                    response.status !== "success" ||
                    !Array.isArray(response.predictions)
                ) {
                    throw new Error("Invalid history response.");
                }

                if (total === null) {

                    total = Number(response.total_predictions);

                    if (!Number.isInteger(total) || total < 0) {
                        throw new Error("Invalid record count.");
                    }
                }

                const batch = response.predictions;

                records.push(...batch);

                offset += batch.length;

                if (batch.length < limit) break;
            }

            const uniqueRecords = [
                ...new Map(
                    records.map(item => [item.id, item])
                ).values()
            ];

            const mappedHistory = uniqueRecords.map(item => ({

                id: item.id,

                customer_id: item.customer_id ?? null,

                date: String(item.created_at || ""),

                HistoricalPurchaseAmount:
                    Number(item.historical_purchase_amount),

                HistoricalCancellations:
                    Number(item.historical_cancellations),

                RecencyDays:
                    Number(item.recency_days),

                HistoricalInvoices:
                    Number(item.historical_invoices),

                prediction:
                    Number(item.prediction),

                cancellation_probability:
                    Number(item.cancellation_probability),

                risk_level:
                    item.risk_level
            }));

            mappedHistory.forEach(validateResult);

            history = mappedHistory;

            historyLoaded = true;
            historyError = "";

            if (
                !predictionInProgress &&
                !sessionResultDisplayed
            ) {

                if (history.length) {
                    displayResult(history[0]);
                } else {
                    resetResult();
                }
            }

            updateDashboard();
            updateHistory();
            updateAnalytics();

            setConnectionStatus(true);

            $("connectionMessage").textContent =
                "MySQL prediction history synchronized successfully.";

            console.log(
                "MySQL records loaded:",
                history.length
            );

            return true;

        } catch (error) {

            historyError =
                "Unable to synchronize prediction history: " +
                error.message;

            $("connectionMessage").textContent =
                historyError;

            updateDashboard();
            updateHistory();
            updateAnalytics();

            setConnectionStatus(false);

            return false;
        }

    })();

    try {

        return await refreshPromise;

    } finally {

        refreshPromise = null;
    }
}


// ==========================================
// 8. SUBMIT CUSTOMER PREDICTION
// ==========================================

async function submitPrediction(event) {

    event.preventDefault();

    if (predictionInProgress) return;

    $("errorMessage").textContent = "";

    const fields = [
        "purchase",
        "cancellations",
        "recency",
        "invoices"
    ];

    if (fields.some(id => $(id).value.trim() === "")) {

        $("errorMessage").textContent =
            "Please enter all customer details.";

        return;
    }

    const data = {

        HistoricalPurchaseAmount:
            Number($("purchase").value),

        HistoricalCancellations:
            Number($("cancellations").value),

        RecencyDays:
            Number($("recency").value),

        HistoricalInvoices:
            Number($("invoices").value)
    };

    if (
        Object.values(data).some(
            value => !Number.isFinite(value) || value < 0
        )
    ) {

        $("errorMessage").textContent =
            "Enter valid non-negative values.";

        return;
    }

    const integerValues = [
        data.HistoricalCancellations,
        data.RecencyDays,
        data.HistoricalInvoices
    ];

    if (
        integerValues.some(value =>
            !Number.isInteger(value) ||
            value > 2147483647
        )
    ) {

        $("errorMessage").textContent =
            "Cancellations, recency and invoices must be valid whole numbers.";

        return;
    }

    // Optional customer association

    const selectedCustomer = $("selectedCustomer").value;

    if (selectedCustomer) {

        const customerId = Number(selectedCustomer);

        if (!Number.isSafeInteger(customerId) || customerId <= 0) {

            $("errorMessage").textContent =
                "Invalid customer selection.";

            return;
        }

        data.customer_id = customerId;
    }

    predictionInProgress = true;

    $("predictBtn").disabled = true;

    $("predictBtn").textContent = "Predicting...";

    $("predictionForm").setAttribute("aria-busy", "true");

    if (connectionState !== "connected") {
        setConnectionStatus("loading");
    }

    resetResult();

    $("predictionLabel").textContent =
        "Calculating cancellation probability...";

    try {

        const result = await apiRequest(
            API_URL,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(data)
            }
        );

        validateResult(result);

        displayResult(result);

        sessionResultDisplayed = true;

        setConnectionStatus(true);

        if (result.saved_to_database === true) {

            console.log(
                "Prediction saved to MySQL.",
                result.prediction_id
            );

            if (refreshPromise) {
                await refreshPromise;
            }

            const synced = await loadCloudHistory();

            if (!synced) {

                $("errorMessage").textContent =
                    "Prediction saved, but history refresh failed.";
            }

        } else {

            $("errorMessage").textContent =
                "Prediction generated, but MySQL storage was not confirmed.";
        }

    } catch (error) {

        $("errorMessage").textContent =
            error.name === "AbortError"
                ? "Request timed out. Check history before retrying."
                : "Prediction failed: " + error.message;

        $("predictionLabel").textContent =
            "Prediction unavailable";

        $("recommendation").textContent =
            "Check the error message and try again.";

        if (!error.status || error.status >= 500) {
            setConnectionStatus(false);
        }

    } finally {

        predictionInProgress = false;

        $("predictionForm").removeAttribute("aria-busy");

        $("predictBtn").disabled = false;

        $("predictBtn").textContent =
            "Predict cancellation";
    }
}


// ==========================================
// 9. VALIDATE MODEL RESPONSE
// ==========================================

function validateResult(result) {

    const probability =
        result.cancellation_probability;

    if (
        typeof probability !== "number" ||
        !Number.isFinite(probability) ||
        probability < 0 ||
        probability > 1
    ) {
        throw new Error("Invalid cancellation probability.");
    }

    if (![0, 1].includes(result.prediction)) {
        throw new Error("Invalid prediction label.");
    }

    if (!Object.hasOwn(riskColors, result.risk_level)) {
        throw new Error("Invalid risk category.");
    }
}


// ==========================================
// 10. RESET PREVIOUS PREDICTION
// ==========================================

function resetResult() {

    $("probability").textContent =
        "Not calculated";

    $("gauge").dataset.empty = "true";

    $("gauge").style.setProperty(
        "--progress",
        "0"
    );

    $("riskBadge").textContent =
        "No risk classification";

    $("riskBadge").style.color = "";

    $("predictionLabel").textContent =
        "No prediction yet";

    $("recommendation").textContent =
        "Enter customer history and run a prediction.";
}


// ==========================================
// 11. DISPLAY PREDICTION RESULT
// ==========================================

function displayResult(result) {

    const percentage =
        result.cancellation_probability * 100;

    const risk = result.risk_level;

    const color = riskColors[risk];

    $("gauge").dataset.empty = "false";

    $("probability").textContent =
        percentage.toFixed(2) + "%";

    $("gauge").style.setProperty(
        "--progress",
        String(percentage)
    );

    $("gauge").style.setProperty(
        "--risk-color",
        color
    );

    $("riskBadge").textContent =
        risk + " Risk";

    $("riskBadge").style.color = color;

    $("predictionLabel").textContent =
        result.prediction === 1
            ? "Cancellation Predicted"
            : "Cancellation Not Predicted";

    const recommendations = {

        "Low":
            "Continue normal customer engagement.",

        "Moderate":
            "Monitor customer activity and offer assistance.",

        "High":
            "Review previous cancellations and customer concerns.",

        "Very High":
            "Prioritize customer support and investigate cancellation patterns."
    };

    $("recommendation").textContent =
        recommendations[risk];

    console.log("Prediction displayed successfully.");
}


// ==========================================
// 12. UPDATE DASHBOARD
// ==========================================

function updateDashboard() {

    const hasData =
        historyLoaded && history.length > 0;

    $("statsRow").hidden = !hasData;

    $("statsMessage").hidden =
        hasData && !historyError;

    $("statsMessage").textContent =
        historyError
            ? historyError + (
                hasData
                    ? " Showing last synchronized records."
                    : ""
            )
            : !historyLoaded
                ? "Loading prediction statistics..."
                : "No predictions yet. Run one to see results here.";

    if (!hasData) return;

    $("totalPredictions").textContent =
        history.length;

    const average = history.reduce(
        (sum, item) =>
            sum + item.cancellation_probability,
        0
    ) / history.length;

    $("averageRisk").textContent =
        (average * 100).toFixed(2) + "%";

    $("highRiskCount").textContent =
        history.filter(
            item => item.prediction === 1
        ).length;
}


// ==========================================
// 13. UPDATE HISTORY TABLE
// ==========================================

function updateHistory() {

    const tbody = $("historyBody");

    tbody.replaceChildren();

    if (historyError) {

        const row = tbody.insertRow();

        const cell = row.insertCell();

        cell.colSpan = 9;

        cell.textContent =
            historyError +
            (historyLoaded
                ? " Showing last synchronized records."
                : "");
    }

    if (!historyLoaded || history.length === 0) {

        if (historyError) return;

        const row = tbody.insertRow();

        const cell = row.insertCell();

        cell.colSpan = 9;

        cell.textContent = historyLoaded
            ? "No predictions recorded yet."
            : "Loading MySQL prediction history...";

        return;
    }

    history.forEach(item => {

        const row = tbody.insertRow();

        const values = [

            item.date.replace("T", " "),

            currencyFormatter.format(
                item.HistoricalPurchaseAmount
            ),

            item.HistoricalCancellations,

            item.RecencyDays,

            item.HistoricalInvoices,

            (item.cancellation_probability * 100)
                .toFixed(2) + "%",

            item.risk_level,

            item.customer_id ?? "Not linked"
        ];

        values.forEach((value, index) => {

            const cell = row.insertCell();

            cell.textContent = value;

            if (index === 6) {
                cell.style.color =
                    riskColors[item.risk_level];
            }
        });

        const actionCell = row.insertCell();

        const deleteBtn = document.createElement("button");

        deleteBtn.type = "button";

        deleteBtn.className = "secondary";

        deleteBtn.textContent = "Delete";

        deleteBtn.style.color = "#f87171";

        deleteBtn.disabled = historyDeleting;

        deleteBtn.addEventListener("click", () => {
            deletePrediction(item.id);
        });

        actionCell.appendChild(deleteBtn);
    });
}


// ==========================================
// 14. DELETE INDIVIDUAL PREDICTION
// ==========================================

async function deletePrediction(predictionId) {

    if (historyDeleting) return;

    const confirmed = confirm(
        "Permanently delete this prediction?"
    );

    if (!confirmed) return;

    historyDeleting = true;

    updateHistory();

    try {

        const response = await apiRequest(
            getEndpoint(`/history/${predictionId}`),
            {
                method: "DELETE"
            }
        );

        if (response.status !== "success") {
            throw new Error("Prediction deletion failed.");
        }

        history = history.filter(
            item => item.id !== predictionId
        );

        sessionResultDisplayed = false;

        if (history.length) {
            displayResult(history[0]);
        } else {
            resetResult();
        }

        updateDashboard();
        updateHistory();
        updateAnalytics();

        if (refreshPromise) {
            await refreshPromise;
        }

        const synced = await loadCloudHistory();

        alert(
            synced
                ? "Prediction deleted successfully."
                : "Prediction deleted, but history refresh failed."
        );

    } catch (error) {

        alert(
            "Unable to delete prediction: " +
            error.message
        );

    } finally {

        historyDeleting = false;

        updateHistory();
    }
}


// ==========================================
// 15. UPDATE ANALYTICS
// ==========================================

function updateAnalytics() {

    const chart = $("riskChart");

    chart.replaceChildren();

    if (!historyLoaded || historyError) {

        const message = document.createElement("div");

        message.textContent =
            historyError ||
            "Loading prediction analytics...";

        chart.appendChild(message);

        if (!historyLoaded) return;
    }

    if (history.length === 0) {

        if (!historyError) {

            chart.textContent =
                "No predictions yet. Run one to see the risk distribution.";
        }

        return;
    }

    Object.keys(riskColors).forEach(risk => {

        const count = history.filter(
            item => item.risk_level === risk
        ).length;

        const percentage =
            count / history.length * 100;

        const row = document.createElement("div");

        row.className = "chart-row";

        const label = document.createElement("div");

        label.className = "chart-label";

        label.textContent =
            risk + " Risk — " +
            count + " predictions (" +
            percentage.toFixed(1) + "%)";

        const track = document.createElement("div");

        track.className = "chart-track";

        const fill = document.createElement("div");

        fill.className = "chart-fill";

        fill.style.width = percentage + "%";

        fill.style.background = riskColors[risk];

        track.appendChild(fill);

        row.append(label, track);

        chart.appendChild(row);
    });
}


// ==========================================
// 16. API SETTINGS
// ==========================================

function saveEndpoint() {

    API_URL = DEFAULT_API;

    $("apiEndpoint").value = DEFAULT_API;

    $("connectionMessage").textContent =
        "Official cloud API endpoint selected.";

    checkConnection();
}


// ==========================================
// 17. CHECK BACKEND AND MYSQL CONNECTION
// ==========================================

async function checkConnection() {

    if (connectionCheck) return connectionCheck;

    connectionCheck = (async () => {

        if (connectionState !== "connected") {
            setConnectionStatus("loading");
        }

        $("connectionMessage").textContent =
            "Checking FastAPI and MySQL connection...";

        try {

            const backend = await apiRequest(
                getEndpoint("/")
            );

            if (backend.status !== "running") {
                throw new Error("Backend unavailable.");
            }

            const database = await apiRequest(
                getEndpoint("/database-status")
            );

            if (database.status !== "connected") {
                throw new Error("MySQL unavailable.");
            }

            setConnectionStatus(true);

            const historySynced = await loadCloudHistory();

            const customersSynced = await loadCustomers();

            $("connectionMessage").textContent =
                historySynced && customersSynced
                    ? "FastAPI and MySQL connected successfully!"
                    : "Database connected, but record synchronization failed.";

            console.log(
                "FastAPI and MySQL connection verified."
            );

        } catch (error) {

            setConnectionStatus(false);

            $("connectionMessage").textContent =
                "Connection failed: " + error.message;

            console.error(
                "Connection failed:",
                error.message
            );
        }

    })();

    try {

        return await connectionCheck;

    } finally {

        connectionCheck = null;
    }
}


// ==========================================
// 18. CONNECTION INDICATOR
// ==========================================

function setConnectionStatus(connected) {

    connectionState =
        connected === "loading"
            ? "loading"
            : connected
                ? "connected"
                : "offline";

    $("statusDot").dataset.state =
        connectionState;

    $("apiStatus").textContent = {

        loading: "Connecting to server...",

        connected: "API connected",

        offline: "Cloud sync unavailable"

    }[connectionState];

    $("serverLoading").hidden =
        connectionState !== "loading";
}


// ==========================================
// 19. EXPORT MYSQL HISTORY AS CSV
// ==========================================

async function exportCSV() {

    const synced = await loadCloudHistory();

    if (!synced) {

        alert(
            "Unable to retrieve current prediction records."
        );

        return;
    }

    if (history.length === 0) {

        alert("No predictions available to export.");

        return;
    }

    const columns = [

        "id",

        "customer_id",

        "date",

        "HistoricalPurchaseAmount",

        "HistoricalCancellations",

        "RecencyDays",

        "HistoricalInvoices",

        "prediction",

        "cancellation_probability",

        "risk_level"
    ];

    const escapeCSV = value => {

        let text = String(value ?? "");

        if (/^[=+\-@\t\r\n]/.test(text)) {
            text = "'" + text;
        }

        return '"' +
            text.replace(/"/g, '""') +
            '"';
    };

    const csv = [

        columns.join(","),

        ...history.map(item =>

            columns.map(
                key => escapeCSV(item[key])
            ).join(",")
        )

    ].join("\n");

    const blob = new Blob(
        ["\uFEFF", csv],
        {
            type: "text/csv;charset=utf-8;"
        }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        "RetailIQ_MySQL_Predictions.csv";

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(
        () => URL.revokeObjectURL(url),
        1000
    );

    console.log("Prediction CSV exported successfully.");
}


// ==========================================
// 20. INITIALIZE APPLICATION
// ==========================================

// Create new customer management components

initializeCustomerInterface();

// Initialize navigation

document.querySelectorAll(".nav-btn")
    .forEach(button => {

        button.addEventListener("click", () => {

            showPage(button.dataset.page);
        });
    });

// Initialize prediction form

$("predictionForm").addEventListener(
    "submit",
    submitPrediction
);

// Configure fixed API endpoint

$("apiEndpoint").value = API_URL;

$("apiEndpoint").readOnly = true;

// Initialize dashboard

updateDashboard();

updateHistory();

updateAnalytics();

renderCustomers();

setConnectionStatus("loading");

console.log(
    "RetailIQ MySQL application initialized."
);

console.log(
    "Authenticated user:",
    window.currentUser?.user_id
);

// Connect to backend

checkConnection();

// Refresh when user returns to website

document.addEventListener(
    "visibilitychange",
    () => {

        if (
            document.visibilityState === "visible" &&
            !connectionCheck &&
            !predictionInProgress &&
            !historyDeleting &&
            !customerBusy
        ) {

            loadCloudHistory();

            loadCustomers();
        }
    }
);
