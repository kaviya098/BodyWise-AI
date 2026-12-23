
from flask import Flask, render_template, request, redirect, url_for, session, jsonify
import mysql.connector
from werkzeug.security import generate_password_hash, check_password_hash
from chatbot import get_ai_response

app = Flask(__name__)
app.secret_key = "bodywise_secret_key"


# DATABASE CONNECTION
def get_db():
    return mysql.connector.connect(
        host="127.0.0.1",
        port=3306,
        user="root",
        password="",
        database="bodywise"
    )


# HOME
@app.route("/")
def home():
    return render_template("index.html")


# REGISTER
@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        name = request.form["name"]
        email = request.form["email"]
        password = request.form["password"]
        hashed_password = generate_password_hash(password)

        try:
            db = get_db()
            cursor = db.cursor()
            cursor.execute(
                "INSERT INTO users (name, email, password) VALUES (%s, %s, %s)",
                (name, email, hashed_password)
            )
            db.commit()
            cursor.close()
            db.close()
            return redirect(url_for("login"))

        except mysql.connector.IntegrityError:
            return "Email already registered!"
        except mysql.connector.Error as error:
            return f"Database Error: {error}"

    return render_template("register.html")


# LOGIN
@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form["email"]
        password = request.form["password"]

        try:
            db = get_db()
            cursor = db.cursor(dictionary=True)
            cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
            user = cursor.fetchone()
            cursor.close()
            db.close()

            if user and check_password_hash(user["password"], password):
                session["user_id"] = user["id"]
                session["user_name"] = user["name"]
                return redirect(url_for("dashboard"))

            return "Invalid email or password!"

        except mysql.connector.Error as error:
            return f"Database Error: {error}"

    return render_template("login.html")


# DASHBOARD
@app.route("/dashboard")
def dashboard():
    if "user_id" not in session:
        return redirect(url_for("login"))

    return render_template("dashboard.html", name=session["user_name"])


# ANALYSIS
@app.route("/analysis")
def analysis():
    if "user_id" not in session:
        return redirect(url_for("login"))

    return render_template("analysis.html")


# SAVE ANALYSIS RESULT
@app.route("/save_result", methods=["POST"])
def save_result():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Please login first"}), 401

    try:
        data = request.get_json(silent=True) or {}
        mode = data.get("mode", "practice")

        posture = float(data.get("posture", 0))
        eye = float(data.get("eye", 0))
        gesture = float(data.get("gesture", 0))

        if not all(0 <= score <= limit for score, limit in [
            (posture, 40), (eye, 30), (gesture, 30)
        ]):
            return jsonify({"success": False, "message": "Invalid score values."}), 400

        overall = posture + eye + gesture
        db = get_db()
        cursor = db.cursor()
        cursor.execute("""
            INSERT INTO analysis_results
            (user_id, mode, posture_score, eye_score, gesture_score, overall_score)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (session["user_id"], mode, posture, eye, gesture, overall))
        db.commit()
        cursor.close()
        db.close()

        return jsonify({
            "success": True,
            "message": "Analysis result saved successfully",
            "overall": round(overall, 2)
        })

    except Exception as error:
        return jsonify({"success": False, "message": str(error)}), 500


# HISTORY
@app.route("/history")
def history():
    if "user_id" not in session:
        return redirect(url_for("login"))

    try:
        db = get_db()
        cursor = db.cursor(dictionary=True)
        cursor.execute("""
            SELECT id, mode, posture_score, eye_score, gesture_score,
                   overall_score, created_at
            FROM analysis_results
            WHERE user_id = %s
            ORDER BY created_at DESC
        """, (session["user_id"],))
        results = cursor.fetchall()
        cursor.close()
        db.close()

        return render_template("history.html", results=results)

    except mysql.connector.Error as error:
        return f"Database Error: {error}"


# PERFORMANCE DATA
@app.route("/progress_data")
def progress_data():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Please login first"}), 401

    try:
        db = get_db()
        cursor = db.cursor(dictionary=True)
        cursor.execute("""
            SELECT DATE_FORMAT(created_at, '%d-%m-%Y %H:%i') AS date,
                   posture_score, eye_score, gesture_score, overall_score
            FROM analysis_results
            WHERE user_id = %s
            ORDER BY created_at ASC
        """, (session["user_id"],))
        results = cursor.fetchall()
        cursor.close()
        db.close()

        return jsonify({"success": True, "results": results})

    except mysql.connector.Error as error:
        return jsonify({"success": False, "message": str(error)}), 500


# GOAL TRACKING
@app.route("/goal")
def goal():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Please login first"}), 401

    try:
        db = get_db()
        cursor = db.cursor(dictionary=True)

        cursor.execute(
            "SELECT target_score FROM user_goals WHERE user_id = %s",
            (session["user_id"],)
        )
        goal_data = cursor.fetchone()

        cursor.execute("""
            SELECT overall_score FROM analysis_results
            WHERE user_id = %s ORDER BY created_at DESC LIMIT 1
        """, (session["user_id"],))
        latest_result = cursor.fetchone()

        cursor.close()
        db.close()

        target = float(goal_data["target_score"]) if goal_data else 80.0

        if latest_result:
            current = float(latest_result["overall_score"])
            progress = min((current / target) * 100, 100)
            remaining = max(target - current, 0)
        else:
            current = None
            progress = 0
            remaining = target

        return jsonify({
            "success": True,
            "target_score": round(target, 2),
            "current_score": round(current, 2) if current is not None else None,
            "progress": round(progress, 1),
            "remaining": round(remaining, 2)
        })

    except Exception as error:
        return jsonify({"success": False, "message": str(error)}), 500


# SAVE / UPDATE GOAL
@app.route("/save_goal", methods=["POST"])
def save_goal():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Please login first"}), 401

    try:
        data = request.get_json(silent=True) or {}
        target = float(data.get("target_score", 80))

        if not 0 < target <= 100:
            return jsonify({
                "success": False,
                "message": "Target score must be between 1 and 100"
            }), 400

        db = get_db()
        cursor = db.cursor()
        cursor.execute("""
            INSERT INTO user_goals (user_id, target_score)
            VALUES (%s, %s)
            ON DUPLICATE KEY UPDATE target_score = VALUES(target_score)
        """, (session["user_id"], target))
        db.commit()
        cursor.close()
        db.close()

        return jsonify({
            "success": True,
            "message": "Goal saved successfully",
            "target_score": target
        })

    except Exception as error:
        return jsonify({"success": False, "message": str(error)}), 500



# FINAL REPORT
@app.route("/report")
def report():
    if "user_id" not in session:
        return redirect(url_for("login"))

    db = None
    cursor = None

    try:
        db = get_db()
        cursor = db.cursor(dictionary=True)

        # Get latest 2 analysis results
        cursor.execute("""
            SELECT mode, posture_score, eye_score, gesture_score,
                   overall_score, created_at
            FROM analysis_results
            WHERE user_id = %s
            ORDER BY created_at DESC
            LIMIT 2
        """, (session["user_id"],))

        rows = cursor.fetchall()

        if not rows:
            return """
                <h2>No analysis result found.</h2>
                <a href="/analysis">Go to Analysis</a>
            """

        result = rows[0]
        previous = rows[1] if len(rows) > 1 else None

        posture = float(result["posture_score"])
        eye = float(result["eye_score"])
        gesture = float(result["gesture_score"])
        overall = float(result["overall_score"])

        # Overall performance
        if overall >= 80:
            level = "Excellent Performance 🏆"
            feedback = "Excellent performance! Keep practicing."

        elif overall >= 60:
            level = "Good Performance 👍"
            feedback = "Good performance! Continue improving."

        elif overall >= 40:
            level = "Average Performance 📈"
            feedback = "Practice regularly to improve your confidence."

        else:
            level = "Needs Improvement 💪"
            feedback = "Practice posture, eye contact and gestures."

        # Posture feedback
        def posture_feedback(score):
            if score >= 36:
                return "Excellent posture! Your body position is stable and confident."
            elif score >= 28:
                return "Good posture. Keep your shoulders straight."
            elif score >= 20:
                return "Avoid leaning and maintain balanced shoulders."
            return "Try to sit or stand upright."

        # Eye contact feedback
        def eye_feedback(score):
            if score >= 27:
                return "Excellent eye contact!"
            elif score >= 21:
                return "Good eye contact. Maintain it consistently."
            elif score >= 15:
                return "Look toward the camera more frequently."
            return "Try to maintain better eye contact."

        # Gesture feedback
        def gesture_feedback(score):
            if score >= 27:
                return "Excellent hand gestures!"
            elif score >= 21:
                return "Good gesture control."
            elif score >= 15:
                return "Use natural hand movements."
            return "Practice simple and natural gestures."

        # PERFORMANCE AREA ANALYSIS
        areas = [
            {"name": "Posture", "score": posture, "max": 40},
            {"name": "Eye Contact", "score": eye, "max": 30},
            {"name": "Gestures", "score": gesture, "max": 30}
        ]

        for area in areas:
            area["percent"] = round(
                (area["score"] / area["max"]) * 100, 1
            )

            if area["percent"] >= 80:
                area["status"] = "Strong"
            elif area["percent"] >= 60:
                area["status"] = "Moderate"
            else:
                area["status"] = "Weak"

        # WEAK AND STRONG AREAS
        weak_areas = [
            area for area in areas
            if area["status"] != "Strong"
        ]

        weak_areas.sort(key=lambda area: area["percent"])

        strong_areas = [
            area for area in areas
            if area["status"] == "Strong"
        ]

        # PERSONALIZED SUGGESTIONS
        tips = {
            "Posture": [
                "Keep your back straight and shoulders relaxed.",
                "Place the camera at eye level.",
                "Avoid leaning to one side while speaking."
            ],

            "Eye Contact": [
                "Look at the camera lens, not at the screen.",
                "Practice natural eye contact while speaking.",
                "Keep your notes close to the camera."
            ],

            "Gestures": [
                "Use natural hand movements while speaking.",
                "Avoid unnecessary hand movements.",
                "Match gestures with important points in your speech."
            ]
        }

        suggestions = []

        for area in weak_areas:
            suggestions.append({
                "area": area["name"],
                "tips": tips[area["name"]]
            })

        if not suggestions:
            suggestions.append({
                "area": "Overall",
                "tips": [
                    "Great job! All your performance areas are strong.",
                    "Try Interview mode to challenge yourself further."
                ]
            })

        # RECOMMENDED ACTIONS
        actions = []

        if weak_areas:
            actions.append(
                f"Focus first on {weak_areas[0]['name']} in your next session."
            )

        actions.append(
            "Practice for 10 minutes daily in front of the camera."
        )

        actions.append(
            "Retake the analysis after 2-3 days and compare your score."
        )

        if overall < 60:
            actions.append(
                "Start with Practice mode before attempting Interview mode."
            )
        else:
            actions.append(
                "Try Interview mode to test your communication skills."
            )

        # IMPROVEMENT PROGRESS
        if previous:

            prev_overall = float(previous["overall_score"])

            diff = round(overall - prev_overall, 2)

            progress = {
                "has_previous": True,
                "previous_score": prev_overall,
                "change": diff,

                "trend": (
                    "up" if diff > 0
                    else "down" if diff < 0
                    else "same"
                ),

                "posture_change": round(
                    posture - float(previous["posture_score"]), 2
                ),

                "eye_change": round(
                    eye - float(previous["eye_score"]), 2
                ),

                "gesture_change": round(
                    gesture - float(previous["gesture_score"]), 2
                )
            }

        else:
            progress = {
                "has_previous": False
            }

        # SEND ALL DATA TO HTML
        return render_template(
            "report.html",

            mode=result["mode"],

            posture_score=posture,
            eye_score=eye,
            gesture_score=gesture,
            overall_score=overall,

            performance_level=level,

            posture_feedback=posture_feedback(posture),
            eye_feedback=eye_feedback(eye),
            gesture_feedback=gesture_feedback(gesture),

            overall_feedback=feedback,
            report_date=result["created_at"],

            areas=areas,
            weak_areas=weak_areas,
            strong_areas=strong_areas,

            suggestions=suggestions,
            actions=actions,

            progress=progress
        )

    except Exception as error:
        print("REPORT ERROR:", error)
        return "<h2>Unable to generate report. Check the terminal.</h2>", 500

    finally:
        if cursor:
            cursor.close()

        if db and db.is_connected():
            db.close()


# AI CHATBOT PAGE
@app.route("/chatbot")
def chatbot_page():
    if "user_id" not in session:
        return redirect(url_for("login"))

    return render_template("chatbot.html", name=session["user_name"])


# AI CHAT API
@app.route("/chat", methods=["POST"])
def chat():
    if "user_id" not in session:
        return jsonify({"success": False, "reply": "Please login first."}), 401

    try:
        data = request.get_json(silent=True) or {}
        message = data.get("message", "")
        history = data.get("history", [])

        if not isinstance(message, str) or not message.strip():
            return jsonify({
                "success": False,
                "reply": "Please enter a message."
            }), 400

        if not isinstance(history, list):
            history = []

        safe_history = []
        for item in history[-10:]:
            if (
                isinstance(item, dict)
                and item.get("role") in ["user", "assistant"]
                and isinstance(item.get("content"), str)
            ):
                safe_history.append({
                    "role": item["role"],
                    "content": item["content"][:2000]
                })

        reply = get_ai_response(message.strip(), safe_history)

        return jsonify({"success": True, "reply": reply})

    except Exception as error:
        print("Chat Error:", error)
        return jsonify({
            "success": False,
            "reply": "Something went wrong. Please try again."
        }), 500


# LOGOUT
@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("home"))


# RUN APPLICATION
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
