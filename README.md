
# RetailIQ — Online Retail Cancellation Risk Prediction

A full-stack machine learning application that predicts customer cancellation risk using historical retail transaction data, XGBoost, FastAPI, JavaScript and MySQL.

## Live Application

- Website: https://arhathrao.github.io/retail-cancellation-predictor/
- Backend: https://retail-cancellation-predictor.onrender.com/
- API Documentation: https://retail-cancellation-predictor.onrender.com/docs

## 1. Problem Statement

Product returns and order cancellations can cause financial losses, inventory management difficulties and operational inefficiencies in online retail businesses.

RetailIQ helps businesses identify customers with a higher probability of cancellation within the next 30 days using historical purchasing behaviour.

## 2. Project Objectives

- Analyse historical retail transactions.
- Identify customer cancellation patterns.
- Compare multiple machine learning algorithms.
- Predict future customer cancellation risk.
- Classify customers into different risk categories.
- Provide a user-friendly web application.
- Store and manage customer records and predictions securely.

## 3. Dataset

Dataset: UCI Online Retail Dataset

- Original records: 541,909
- Original attributes: 8
- Unique customers used in modelling: 4,372
- Transaction period: December 2010 to December 2011

Dataset source:
https://archive.ics.uci.edu/dataset/352/online+retail

## 4. Machine Learning Methodology

The machine learning workflow includes:

1. Data collection
2. Data cleaning
3. Exploratory data analysis
4. Feature engineering
5. Unsupervised learning
6. Supervised learning
7. Model evaluation
8. Feature selection
9. Decision threshold selection
10. Model deployment

### Algorithms Explored

Supervised learning:

- Logistic Regression
- Decision Tree
- Random Forest
- Gradient Boosting
- XGBoost

Unsupervised learning:

- K-Means Clustering
- Gaussian Mixture Model
- DBSCAN
- Isolation Forest
- Principal Component Analysis

## 5. Final Machine Learning Model

| Parameter | Value |
|---|---|
| Algorithm | XGBoost Classifier |
| Number of features | 4 |
| Decision threshold | 0.275 |
| Prediction horizon | 30 days |
| Test samples | 7,668 |

### Selected Features

| Feature | Description |
|---|---|
| HistoricalPurchaseAmount | Historical purchase amount in GBP |
| HistoricalCancellations | Number of previous cancellations |
| RecencyDays | Days since the last purchase |
| HistoricalInvoices | Number of historical invoices |

### Model Performance

| Evaluation Metric | Test Result |
|---|---:|
| Accuracy | 91.25% |
| Precision | 35.36% |
| Recall | 27.66% |
| F1-Score | 0.3104 |
| ROC-AUC | 0.7779 |
| PR-AUC | 0.2762 |

The dataset is imbalanced. Therefore, accuracy alone is not sufficient to evaluate the model.

### Confusion Matrix

| Actual / Predicted | No Cancellation | Cancellation |
|---|---:|---:|
| No Cancellation | 6846 | 276 |
| Cancellation | 395 | 151 |

## 6. Risk Classification

| Cancellation Probability | Risk Level |
|---|---|
| Below 10% | Low |
| 10% to below 27.5% | Moderate |
| 27.5% to below 50% | High |
| 50% and above | Very High |

A cancellation is predicted when the probability is greater than or equal to 27.5%.

## 7. System Architecture

```mermaid
flowchart TD
    A[Retail Business User] --> B[Web Frontend]
    B -->|HTTPS and JSON| C[FastAPI Backend]
    C --> D[JWT Authentication]
    C --> E[XGBoost Model]
    C --> F[MySQL Database]
    D --> F
    E --> C
    C --> B
    F --> G[Users]
    F --> H[Customers]
    F --> I[Predictions]
```

## 8. Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| Machine Learning | XGBoost, Scikit-learn |
| Data Processing | Pandas, NumPy |
| Model Serialization | Joblib |
| Database | MySQL 8.4 |
| Database Connector | PyMySQL |
| Authentication | JWT |
| Password Hashing | Argon2 |
| Frontend Hosting | GitHub Pages |
| Backend Hosting | Render |
| Database Hosting | Enzonic |
| Version Control | GitHub |

## 9. Application Features

### User Authentication

- User registration
- Secure password hashing
- User login
- JWT-based authentication
- Protected API endpoints
- Session expiration
- Logout
- User-specific data access

### Customer Management

- Add customer records
- View registered customers
- Update customer information
- Delete customer records
- Associate predictions with customers

### Cancellation Risk Prediction

- Four-feature prediction form
- Input validation
- Cancellation probability
- Risk classification
- Suggested actions based on risk
- Automatic prediction storage

### Analytics Dashboard

- Total predictions
- Mean cancellation probability
- Predicted cancellations
- Risk distribution
- Model performance information

### Prediction History

- View previous predictions
- Delete individual predictions
- Export prediction history as CSV
- User-specific prediction records

## 10. Database Design

The application uses a relational MySQL database with three primary tables.

### Users

- user_id (Primary Key)
- full_name
- email (Unique)
- password_hash
- role
- created_at

### Customers

- customer_id (Primary Key)
- user_id (Foreign Key)
- customer_name
- country
- created_at

### Predictions

- id (Primary Key)
- user_id (Foreign Key)
- customer_id (Optional Foreign Key)
- historical_purchase_amount
- historical_cancellations
- recency_days
- historical_invoices
- prediction
- cancellation_probability
- risk_level
- created_at

### Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ CUSTOMERS : manages
    USERS ||--o{ PREDICTIONS : generates
    CUSTOMERS o|--o{ PREDICTIONS : associated_with
```

### Database Integrity

- Primary key constraints
- Foreign key constraints
- Unique email constraint
- Non-negative feature constraints
- Probability range validation
- Restricted deletion of customers with linked predictions
- Customer ownership validation
- User-specific data retrieval

## 11. API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | / | Backend status |
| GET | /database-status | MySQL connection status |
| POST | /register | Register a user |
| POST | /login | Authenticate a user |
| GET | /me | Retrieve authenticated user |
| GET | /customers | Retrieve customers |
| POST | /customers | Create customer |
| PUT | /customers/{customer_id} | Update customer |
| DELETE | /customers/{customer_id} | Delete customer |
| POST | /predict | Generate and store prediction |
| GET | /history | Retrieve prediction history |
| DELETE | /history/{prediction_id} | Delete prediction |

Protected endpoints require a valid JWT access token.

### Example Prediction Request

```json
{
  "HistoricalPurchaseAmount": 2500,
  "HistoricalCancellations": 2,
  "RecencyDays": 15,
  "HistoricalInvoices": 10
}
```

### Example Prediction Result

- Cancellation probability: 26.61%
- Prediction: No Cancellation
- Risk level: Moderate

## 12. Stakeholders

The application is intended for:

- Retail business owners
- Customer relationship managers
- Retail operations teams
- Customer support teams
- Business analysts

Stakeholders can use cancellation risk predictions to prioritise customer engagement and support.

## 13. Security and Testing

The application has been tested for:

- User registration and login
- Customer creation, retrieval, updating and deletion
- Model prediction
- Prediction storage and retrieval
- CSV export
- Database connection
- Foreign key integrity
- Cross-account customer visibility
- Prevention of unauthorised customer editing
- Prevention of unauthorised customer deletion
- Prevention of unauthorised prediction linking

JWT secrets and database credentials are stored as environment variables rather than embedded in application source code.

## 14. Project Structure

```text
retail-cancellation-predictor/
|
|-- docs/
|   |-- index.html
|   |-- login.html
|   |-- style.css
|   |-- script.js
|   |-- auth.js
|   |-- dashboard-auth.js
|
|-- fastapi_mysql.py
|-- mysql_connection.py
|-- retail_xgboost_4features.joblib
|-- retail_xgboost_config.json
|-- requirements-api.txt
|-- README.md
|
|-- fastapi_app.py
|-- streamlit_app.py
|-- requirements.txt
```

The active deployment uses fastapi_mysql.py.
Earlier implementation files are retained for reference.

## 15. Local Backend Setup

Clone the repository:

```bash
git clone https://github.com/ArhathRao/retail-cancellation-predictor.git
cd retail-cancellation-predictor
```

Install dependencies:

```bash
pip install -r requirements-api.txt
```

Configure the following environment variables with valid credentials:

```text
MYSQL_HOST
MYSQL_PORT
MYSQL_DATABASE
MYSQL_USER
MYSQL_PASSWORD
JWT_SECRET
JWT_EXPIRY_MINUTES
```

Create the required MySQL database tables before starting the backend.

Start the FastAPI server:

```bash
uvicorn fastapi_mysql:app --reload
```

Open the API documentation:

http://127.0.0.1:8000/docs

## 16. Limitations

- The model is trained on historical retail data from 2010–2011.
- The dataset contains imbalanced cancellation classes.
- The model does not identify the exact reason for cancellation.
- Predictions represent customer-level risk rather than individual product-level risk.
- Predictions are probabilistic and should support, not replace, business decisions.
- Free hosting services may introduce cold-start delays.
- Database automatic wake-up reliability is not guaranteed.
- Email verification, password recovery and advanced role-based permissions are not currently implemented.

## 17. Future Enhancements

- Real-time retail platform integration
- Automated customer transaction imports
- Advanced role-based access control
- Product-level return prediction
- Explainable AI using SHAP
- Automated high-risk customer alerts
- Model retraining with recent transaction data
- Advanced business intelligence dashboards

## 18. Conclusion

RetailIQ integrates machine learning, web development, database management and secure authentication into a single application.

The system goes beyond basic prediction by providing customer management, persistent prediction history, risk analytics and user-specific data access.

Developed as an academic machine learning and full-stack web development project.
