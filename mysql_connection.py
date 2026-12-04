import os
import ssl
import pymysql


# Establish a secure MySQL connection
def get_mysql_connection():

    return pymysql.connect(
        host=os.environ["MYSQL_HOST"],
        port=int(os.environ["MYSQL_PORT"]),
        user=os.environ["MYSQL_USER"],
        password=os.environ["MYSQL_PASSWORD"],
        database=os.environ["MYSQL_DATABASE"],
        ssl=ssl.create_default_context(),
        connect_timeout=30,
        read_timeout=30,
        write_timeout=30,
        cursorclass=pymysql.cursors.DictCursor
    )


# Test database connectivity
def test_mysql_connection():

    print("Connecting to MySQL...")

    with get_mysql_connection() as conn:

        with conn.cursor() as cursor:

            cursor.execute("select version() as version")
            version = cursor.fetchone()

            cursor.execute("select database() as db")
            database = cursor.fetchone()

            cursor.execute("show tables")
            tables = cursor.fetchall()

            print("MySQL connected successfully!")
            print("Version:", version)
            print("Database:", database)
            print("Tables:", tables)

            return {
                "status": "connected",
                "version": version,
                "database": database,
                "tables": tables
            }


if __name__ == "__main__":
    test_mysql_connection()
