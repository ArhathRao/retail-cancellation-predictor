
from pathlib import Path
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import os
import json
import joblib
import logging
import pandas as pd
import pymysql
import jwt

from fastapi import FastAPI, HTTPException, Query, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field, EmailStr
from pwdlib import PasswordHash
from mysql_connection import get_mysql_connection


# ==========================================
# 1. INITIALIZE FASTAPI
# ==========================================

app = FastAPI(title="RetailIQ MySQL API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://arhathrao.github.io"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"]
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# ==========================================
# 2. DATABASE CONNECTION MANAGEMENT
# ==========================================

@contextmanager
def database():

    try:
        conn = get_mysql_connection()

    except Exception as e:

        logger.error(
            "MySQL connection failed: %s",
            type(e).__name__
        )

        raise HTTPException(
            status_code=503,
            detail="Database unavailable"
        )

    try:

        with conn.cursor() as cursor:
            yield cursor

        conn.commit()

    except HTTPException:

        conn.rollback()
        raise

    except pymysql.MySQLError as e:

        conn.rollback()

        logger.error(
            "Database operation failed: %s",
            type(e).__name__
        )

        raise HTTPException(
            status_code=503,
            detail="Database operation failed"
        )

    finally:

        conn.close()


# ==========================================
# 3. JWT AND PASSWORD CONFIGURATION
# ==========================================

JWT_SECRET = os.environ["JWT_SECRET"]

JWT_EXPIRY = int(
    os.getenv("JWT_EXPIRY_MINUTES", "60")
)

JWT_ALGORITHM = "HS256"

if len(JWT_SECRET) < 32 or JWT_EXPIRY <= 0:
    raise ValueError("Invalid JWT configuration")

password_hasher = PasswordHash.recommended()

security = HTTPBearer(auto_error=False)

dummy_hash = password_hasher.hash(
    "unused-dummy-password"
)


def create_access_token(user_id):

    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=JWT_EXPIRY),
        "iss": "retailiq"
    }

    return jwt.encode(
        payload,
        JWT_SECRET,
        algorithm=JWT_ALGORITHM
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid or expired login session",
        headers={"WWW-Authenticate": "Bearer"}
    )

    if credentials is None:
        raise unauthorized

    try:

        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
            issuer="retailiq",
            options={
                "require": ["sub", "iat", "exp", "iss"]
            }
        )

        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, TypeError):

        raise unauthorized

    with database() as cursor:

        cursor.execute(
            """
            select user_id, full_name, email, role
            from users
            where user_id = %s
            """,
            (user_id,)
        )

        user = cursor.fetchone()

    if not user:
        raise unauthorized

    return user


# ==========================================
# 4. LOAD XGBOOST MODEL
# ==========================================

base = Path(__file__).resolve().parent

print("Loading final XGBoost model...")

model = joblib.load(
    base / "retail_xgboost_4features.joblib"
)

with (base / "retail_xgboost_config.json").open() as f:

    config = json.load(f)

features = config["features"]
threshold = float(config["threshold"])

expected = [
    "HistoricalPurchaseAmount",
    "HistoricalCancellations",
    "RecencyDays",
    "HistoricalInvoices"
]

if (
    len(features) != 4
    or set(features) != set(expected)
    or abs(threshold - 0.275) > 1e-9
):

    raise ValueError("Unexpected model configuration")

print("Model loaded successfully.")
print("Features:", features)
print("Threshold:", threshold)


# ==========================================
# 5. INPUT VALIDATION
# ==========================================

class RegisterInput(BaseModel):

    full_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginInput(BaseModel):

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class CustomerDetails(BaseModel):

    customer_name: str = Field(min_length=1, max_length=150)
    country: str | None = Field(default=None, max_length=100)


class CustomerInput(BaseModel):

    HistoricalPurchaseAmount: float = Field(
        ge=0,
        allow_inf_nan=False
    )

    HistoricalCancellations: int = Field(
        ge=0,
        le=2147483647
    )

    RecencyDays: int = Field(
        ge=0,
        le=2147483647
    )

    HistoricalInvoices: int = Field(
        ge=0,
        le=2147483647
    )

    customer_id: int | None = Field(
        default=None,
        gt=0,
        le=9223372036854775807
    )


# ==========================================
# 6. HOME ENDPOINT
# ==========================================

@app.get("/")
def home():

    return {
        "status": "running",
        "model": "XGBoost",
        "threshold": threshold,
        "prediction_horizon_days": 30
    }


# ==========================================
# 7. DATABASE STATUS
# ==========================================

@app.get("/database-status")
def database_status():

    with database() as cursor:

        cursor.execute("select 1")
        cursor.fetchone()

    return {
        "status": "connected",
        "database": "MySQL"
    }


# ==========================================
# 8. USER REGISTRATION
# ==========================================

@app.post("/register", status_code=201)
def register(data: RegisterInput):

    full_name = data.full_name.strip()
    email = str(data.email).strip().lower()

    if not full_name:

        raise HTTPException(
            status_code=422,
            detail="Name cannot be empty"
        )

    hashed_password = password_hasher.hash(
        data.password
    )

    with database() as cursor:

        try:

            cursor.execute(
                """
                insert into users
                (full_name, email, password_hash)
                values (%s, %s, %s)
                """,
                (full_name, email, hashed_password)
            )

        except pymysql.err.IntegrityError as e:

            if e.args[0] == 1062:

                raise HTTPException(
                    status_code=409,
                    detail="Email already registered"
                )

            raise

        user_id = cursor.lastrowid

    print("New user registered successfully.")

    return {
        "status": "success",
        "message": "Registration successful",
        "user_id": user_id
    }


# ==========================================
# 9. USER LOGIN
# ==========================================

@app.post("/login")
def login(data: LoginInput):

    email = str(data.email).strip().lower()

    with database() as cursor:

        cursor.execute(
            """
            select user_id, full_name, email,
                   password_hash, role
            from users
            where email = %s
            """,
            (email,)
        )

        user = cursor.fetchone()

    stored_hash = (
        user["password_hash"]
        if user else dummy_hash
    )

    valid = password_hasher.verify(
        data.password,
        stored_hash
    )

    if not user or not valid:

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    token = create_access_token(user["user_id"])

    print("User login successful.")

    return {
        "status": "success",
        "access_token": token,
        "token_type": "bearer",
        "expires_in": JWT_EXPIRY * 60,
        "user": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user["role"]
        }
    }


# ==========================================
# 10. CURRENT USER PROFILE
# ==========================================

@app.get("/me")
def current_user(user=Depends(get_current_user)):

    return user


# ==========================================
# 11. ADD CUSTOMER
# ==========================================

@app.post("/customers", status_code=201)
def add_customer(
    data: CustomerDetails,
    user=Depends(get_current_user)
):

    name = data.customer_name.strip()

    if not name:

        raise HTTPException(
            status_code=422,
            detail="Customer name cannot be empty"
        )

    with database() as cursor:

        cursor.execute(
            """
            insert into customers
            (user_id, customer_name, country)
            values (%s, %s, %s)
            """,
            (
                user["user_id"],
                name,
                data.country
            )
        )

        customer_id = cursor.lastrowid

    return {
        "status": "success",
        "customer_id": customer_id,
        "message": "Customer added successfully"
    }


# ==========================================
# 12. RETRIEVE CUSTOMERS
# ==========================================

@app.get("/customers")
def get_customers(user=Depends(get_current_user)):

    with database() as cursor:

        cursor.execute(
            """
            select customer_id, customer_name,
                   country, created_at
            from customers
            where user_id = %s
            order by customer_id desc
            """,
            (user["user_id"],)
        )

        customers = cursor.fetchall()

    return {
        "status": "success",
        "customers": customers
    }


# ==========================================
# 13. UPDATE CUSTOMER
# ==========================================

@app.put("/customers/{customer_id}")
def update_customer(
    customer_id: int,
    data: CustomerDetails,
    user=Depends(get_current_user)
):

    name = data.customer_name.strip()

    if not name:

        raise HTTPException(
            status_code=422,
            detail="Customer name cannot be empty"
        )

    with database() as cursor:

        cursor.execute(
            """
            select customer_id
            from customers
            where customer_id = %s
            and user_id = %s
            for update
            """,
            (customer_id, user["user_id"])
        )

        if not cursor.fetchone():

            raise HTTPException(
                status_code=404,
                detail="Customer not found"
            )

        cursor.execute(
            """
            update customers
            set customer_name = %s,
                country = %s
            where customer_id = %s
            and user_id = %s
            """,
            (
                name,
                data.country,
                customer_id,
                user["user_id"]
            )
        )

    return {
        "status": "success",
        "message": "Customer updated successfully"
    }


# ==========================================
# 14. DELETE CUSTOMER
# ==========================================

@app.delete("/customers/{customer_id}")
def delete_customer(
    customer_id: int,
    user=Depends(get_current_user)
):

    with database() as cursor:

        try:

            cursor.execute(
                """
                delete from customers
                where customer_id = %s
                and user_id = %s
                """,
                (customer_id, user["user_id"])
            )

        except pymysql.err.IntegrityError as e:

            if e.args[0] == 1451:

                raise HTTPException(
                    status_code=409,
                    detail="Customer has linked predictions"
                )

            raise

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Customer not found"
            )

    return {
        "status": "success",
        "message": "Customer deleted successfully"
    }


# ==========================================
# 15. ML PREDICTION
# ==========================================

@app.post("/predict")
def predict(
    data: CustomerInput,
    user=Depends(get_current_user)
):

    print("Received authenticated prediction request.")

    frame = pd.DataFrame(
        [data.model_dump(exclude={"customer_id"})],
        columns=features
    )

    probability = float(
        model.predict_proba(frame)[0][1]
    )

    prediction = int(probability >= threshold)

    risk = (
        "Low" if probability < 0.10
        else "Moderate" if probability < threshold
        else "High" if probability < 0.50
        else "Very High"
    )

    result = {
        "prediction": prediction,
        "cancellation_probability": round(probability, 4),
        "risk_level": risk,
        "saved_to_database": False
    }

    # ======================================
    # 16. SAVE PREDICTION TO MYSQL
    # ======================================

    try:

        with database() as cursor:

            if data.customer_id is not None:

                cursor.execute(
                    """
                    select customer_id
                    from customers
                    where customer_id = %s
                    and user_id = %s
                    for update
                    """,
                    (
                        data.customer_id,
                        user["user_id"]
                    )
                )

                if not cursor.fetchone():

                    raise HTTPException(
                        status_code=404,
                        detail="Customer not found"
                    )

            cursor.execute(
                """
                insert into predictions (
                    user_id,
                    customer_id,
                    historical_purchase_amount,
                    historical_cancellations,
                    recency_days,
                    historical_invoices,
                    prediction,
                    cancellation_probability,
                    risk_level
                )
                values (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s
                )
                """,
                (
                    user["user_id"],
                    data.customer_id,
                    data.HistoricalPurchaseAmount,
                    data.HistoricalCancellations,
                    data.RecencyDays,
                    data.HistoricalInvoices,
                    prediction,
                    probability,
                    risk
                )
            )

            prediction_id = cursor.lastrowid

        result["saved_to_database"] = True
        result["prediction_id"] = prediction_id

        print("Prediction saved to MySQL.")
        print("Risk level:", risk)

    except HTTPException as e:

        if e.status_code != 503:
            raise

        logger.warning("Prediction could not be saved.")

    return result


# ==========================================
# 17. PERSONAL PREDICTION HISTORY
# ==========================================

@app.get("/history")
def get_history(
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user=Depends(get_current_user)
):

    with database() as cursor:

        cursor.execute(
            """
            select count(*) as total
            from predictions
            where user_id = %s
            """,
            (user["user_id"],)
        )

        total = cursor.fetchone()["total"]

        cursor.execute(
            """
            select id, customer_id,
                   historical_purchase_amount,
                   historical_cancellations,
                   recency_days,
                   historical_invoices,
                   prediction,
                   cancellation_probability,
                   risk_level,
                   created_at
            from predictions
            where user_id = %s
            order by created_at desc, id desc
            limit %s offset %s
            """,
            (
                user["user_id"],
                limit,
                offset
            )
        )

        predictions = cursor.fetchall()

    return {
        "status": "success",
        "total_predictions": total,
        "predictions": predictions
    }


# ==========================================
# 18. DELETE PREDICTION
# ==========================================

@app.delete("/history/{prediction_id}")
def delete_prediction(
    prediction_id: int,
    user=Depends(get_current_user)
):

    with database() as cursor:

        cursor.execute(
            """
            delete from predictions
            where id = %s
            and user_id = %s
            """,
            (prediction_id, user["user_id"])
        )

        if cursor.rowcount == 0:

            raise HTTPException(
                status_code=404,
                detail="Prediction not found"
            )

    return {
        "status": "success",
        "message": "Prediction deleted successfully"
    }


print("RetailIQ MySQL API initialized successfully.")
