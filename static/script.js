```javascript
const video = document.getElementById("video");

// =====================================
// CANVAS
// =====================================

const canvas = document.createElement("canvas");

canvas.width = 640;
canvas.height = 360;

canvas.style.display = "block";
canvas.style.margin = "15px auto";
canvas.style.borderRadius = "12px";

if (video) {
    video.style.display = "none";

    if (video.parentNode) {
        video.parentNode.insertBefore(canvas, video.nextSibling);
    }
}

const ctx = canvas.getContext("2d");

// =====================================
// AI VARIABLES
// =====================================

let poseModel = null;
let faceMesh = null;

let detecting = false;
let aiReady = false;
let faceReady = false;

let latestFaceResults = null;

// =====================================
// SCORE VARIABLES
// =====================================

let postureScore = 40;
let eyeScore = 30;
let gestureScore = 30;

// =====================================
// PREVIOUS WRIST POSITIONS
// =====================================

let previousLeftWrist = null;
let previousRightWrist = null;

// =====================================
// HELPER FUNCTION
// =====================================

function setText(id, text) {

    const element = document.getElementById(id);

    if (element) {
        element.innerText = text;
    }
}

// =====================================
// DISTANCE FUNCTION
// =====================================

function distance(a, b) {

    return Math.sqrt(
        Math.pow(a.x - b.x, 2) +
        Math.pow(a.y - b.y, 2)
    );
}

// =====================================
// EYE RATIO
// =====================================

function eyeRatio(top, bottom, left, right) {

    const vertical = distance(top, bottom);
    const horizontal = distance(left, right);

    if (horizontal === 0) {
        return 0;
    }

    return vertical / horizontal;
}

// =====================================
// LOAD FACE MESH
// =====================================

async function loadFaceMesh() {

    if (faceMesh) {
        return;
    }

    if (typeof FaceMesh === "undefined") {

        console.error("FaceMesh library not loaded");

        setText(
            "eyeContact",
            "Face AI library not loaded ❌"
        );

        return;
    }

    try {

        faceMesh = new FaceMesh({

            locateFile: function(file) {

                return "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/" + file;

            }

        });

        faceMesh.setOptions({

            maxNumFaces: 1,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5

        });

        faceMesh.onResults(function(results) {

            latestFaceResults = results;

        });

        faceReady = true;

        console.log("Face Mesh Ready ✅");

    }
    catch (error) {

        console.error("Face Mesh Error:", error);

        setText(
            "eyeContact",
            "Eye AI could not load ❌"
        );

    }
}

// =====================================
// LOAD POSE MODEL
// =====================================

async function loadPoseModel() {

    if (poseModel) {

        await loadFaceMesh();

        return;
    }

    try {

        setText(
            "status",
            "Loading AI model... 🤖"
        );

        // =================================
        // POSE MODEL
        // =================================

        if (typeof Pose === "undefined") {

            setText(
                "status",
                "Pose AI library not loaded ❌"
            );

            console.error("MediaPipe Pose library not loaded");

            return;
        }

        poseModel = new Pose({

            locateFile: function(file) {

                return "https://cdn.jsdelivr.net/npm/@mediapipe/pose/" + file;

            }

        });

        poseModel.setOptions({

            modelComplexity: 0,
            smoothLandmarks: true,
            enableSegmentation: false,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5

        });

        // =================================
        // POSE RESULTS
        // =================================

        poseModel.onResults(function(results) {

            // =================================
            // DRAW CAMERA
            // =================================

            ctx.clearRect(
                0,
                0,
                canvas.width,
                canvas.height
            );

            if (results.image) {

                ctx.drawImage(
                    results.image,
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );

            }

            // =================================
            // BODY DETECTED
            // =================================

            if (
                results.poseLandmarks &&
                results.poseLandmarks.length > 0
            ) {

                const landmarks = results.poseLandmarks;

                // =================================
                // GREEN BODY LINES
                // =================================

                if (typeof drawConnectors !== "undefined") {

                    drawConnectors(
                        ctx,
                        landmarks,
                        POSE_CONNECTIONS,
                        {
                            color: "#00FF00",
                            lineWidth: 3
                        }
                    );

                }

                // =================================
                // RED BODY POINTS
                // =================================

                if (typeof drawLandmarks !== "undefined") {

                    drawLandmarks(
                        ctx,
                        landmarks,
                        {
                            color: "#FF0000",
                            lineWidth: 4
                        }
                    );

                }

                // =================================
                // BODY LANDMARKS
                // =================================

                const nose = landmarks[0];

                const leftShoulder = landmarks[11];
                const rightShoulder = landmarks[12];

                const leftHip = landmarks[23];
                const rightHip = landmarks[24];

                const leftWrist = landmarks[15];
                const rightWrist = landmarks[16];

                // =================================
                // POSTURE ANALYSIS
                // =================================

                postureScore = 40;

                let postureText = "Excellent Posture 🌟";

                if (
                    leftShoulder &&
                    rightShoulder &&
                    leftHip &&
                    rightHip
                ) {

                    const shoulderDifference =
                        Math.abs(
                            leftShoulder.y -
                            rightShoulder.y
                        );

                    const hipDifference =
                        Math.abs(
                            leftHip.y -
                            rightHip.y
                        );

                    // =================================
                    // EXCELLENT POSTURE
                    // =================================

                    if (
                        shoulderDifference < 0.05 &&
                        hipDifference < 0.07
                    ) {

                        postureScore = 40;

                        postureText =
                            "Excellent Posture 🌟";

                    }

                    // =================================
                    // SLIGHTLY UNEVEN
                    // =================================

                    else if (
                        shoulderDifference < 0.09
                    ) {

                        postureScore = 30;

                        postureText =
                            "Slightly Uneven Posture ⚠️";

                    }

                    // =================================
                    // LEANING
                    // =================================

                    else {

                        postureScore = 20;

                        if (
                            leftShoulder.y >
                            rightShoulder.y
                        ) {

                            postureText =
                                "Leaning Left ⚠️";

                        }
                        else {

                            postureText =
                                "Leaning Right ⚠️";

                        }

                    }

                    // =================================
                    // HEAD DOWN
                    // =================================

                    if (
                        nose &&
                        nose.visibility > 0.5 &&
                        nose.y > leftShoulder.y + 0.12
                    ) {

                        postureScore = 20;

                        postureText =
                            "Head Down - Improve Posture ⚠️";

                    }

                    // =================================
                    // UNEVEN HIPS
                    // =================================

                    if (hipDifference > 0.10) {

                        postureScore = 20;

                        postureText =
                            "Uneven Body Position ⚠️";

                    }

                }

                setText(
                    "posture",
                    postureText
                );

                // =================================
                // HAND MOVEMENT
                // =================================

                let movementDetected = false;

                if (leftWrist && rightWrist) {

                    // First frame
                    if (!previousLeftWrist) {

                        previousLeftWrist = {
                            x: leftWrist.x,
                            y: leftWrist.y
                        };

                    }

                    if (!previousRightWrist) {

                        previousRightWrist = {
                            x: rightWrist.x,
                            y: rightWrist.y
                        };

                    }

                    const leftMovement =
                        distance(
                            leftWrist,
                            previousLeftWrist
                        );

                    const rightMovement =
                        distance(
                            rightWrist,
                            previousRightWrist
                        );

                    if (
                        leftMovement > 0.025 ||
                        rightMovement > 0.025
                    ) {

                        movementDetected = true;

                    }

                    previousLeftWrist = {
                        x: leftWrist.x,
                        y: leftWrist.y
                    };

                    previousRightWrist = {
                        x: rightWrist.x,
                        y: rightWrist.y
                    };

                }

                // =================================
                // GESTURE SCORE
                // =================================

                if (movementDetected) {

                    gestureScore = 30;

                    setText(
                        "gestures",
                        "Good Hand Movement 🙌 ✅"
                    );

                }
                else {

                    gestureScore = 15;

                    setText(
                        "gestures",
                        "Controlled Hand Movement 👍"
                    );

                }

                // =================================
                // EYE ANALYSIS
                // =================================

                analyzeEyes();

                // =================================
                // OVERALL SCORE
                // =================================

                updateOverallScore();

                setText(
                    "status",
                    "AI Body Detected ✅"
                );

            }
            else {

                // =================================
                // NO BODY
                // =================================

                setText(
                    "status",
                    "Move in front of camera..."
                );

                setText(
                    "posture",
                    "No body detected"
                );

                setText(
                    "gestures",
                    "Waiting for movement..."
                );

                setText(
                    "eyeContact",
                    "Waiting for face..."
                );

                setText(
                    "overallScore",
                    "0 /100"
                );

                setText(
                    "overallMessage",
                    "Waiting for AI analysis..."
                );

            }

        });

        // =================================
        // LOAD FACE AI
        // =================================

        await loadFaceMesh();

        // =================================
        // AI READY
        // =================================

        aiReady = true;

        setText(
            "status",
            "AI Ready - Detecting... 🤖"
        );

        detectPose();

    }
    catch (error) {

        console.error(
            "MediaPipe Error:",
            error
        );

        setText(
            "status",
            "AI model could not load ❌"
        );

    }
}

// =====================================
// EYE ANALYSIS
// =====================================

async function analyzeEyes() {

    if (!faceReady || !faceMesh) {
        return;
    }

    if (!video || !video.srcObject) {
        return;
    }

    try {

        await faceMesh.send({
            image: video
        });

        if (
            !latestFaceResults ||
            !latestFaceResults.multiFaceLandmarks ||
            latestFaceResults.multiFaceLandmarks.length === 0
        ) {

            eyeScore = 10;

            setText(
                "eyeContact",
                "Face not detected ⚠️"
            );

            return;
        }

        const face =
            latestFaceResults.multiFaceLandmarks[0];

        // =================================
        // LEFT EYE
        // =================================

        const leftEyeRatio =
            eyeRatio(
                face[159],
                face[145],
                face[33],
                face[133]
            );

        // =================================
        // RIGHT EYE
        // =================================

        const rightEyeRatio =
            eyeRatio(
                face[386],
                face[374],
                face[362],
                face[263]
            );

        const averageEyeRatio =
            (
                leftEyeRatio +
                rightEyeRatio
            ) / 2;

        // =================================
        // EYES CLOSED
        // =================================

        if (averageEyeRatio < 0.20) {

            eyeScore = 5;

            setText(
                "eyeContact",
                "Eyes Closed 😴"
            );

        }

        // =================================
        // EYES OPEN
        // =================================

        else {

            eyeScore = 30;

            setText(
                "eyeContact",
                "Eyes Open 👀 ✅"
            );

        }

        updateOverallScore();

    }
    catch (error) {

        console.error(
            "Eye detection error:",
            error
        );

    }
}

// =====================================
// OVERALL SCORE
// =====================================

function updateOverallScore() {

    const overallScore =
        postureScore +
        eyeScore +
        gestureScore;

    // =================================
    // SCORE
    // =================================

    setText(
        "overallScore",
        overallScore + " /100"
    );

    // =================================
    // MESSAGE
    // =================================

    if (overallScore >= 80) {

        setText(
            "overallMessage",
            "Excellent body language! 🌟 Keep it up!"
        );

    }
    else if (overallScore >= 60) {

        setText(
            "overallMessage",
            "Good body language. Keep improving your presentation skills. 👍"
        );

    }
    else if (overallScore >= 40) {

        setText(
            "overallMessage",
            "Average body language. Focus on posture, eyes and gestures. 🙂"
        );

    }
    else {

        setText(
            "overallMessage",
            "Needs improvement. Focus on posture, eye contact and gestures. ⚠️"
        );

    }

    // =================================
    // DETAILED SCORES
    // =================================

    setText(
        "postureScore",
        postureScore + "/40"
    );

    setText(
        "eyeScore",
        eyeScore + "/30"
    );

    setText(
        "gestureScore",
        gestureScore + "/30"
    );

    // =================================
    // PROGRESS BARS
    // =================================

    const postureBar =
        document.getElementById("postureBar");

    const eyeBar =
        document.getElementById("eyeBar");

    const gestureBar =
        document.getElementById("gestureBar");

    if (postureBar) {

        postureBar.style.width =
            (postureScore / 40 * 100) + "%";

    }

    if (eyeBar) {

        eyeBar.style.width =
            (eyeScore / 30 * 100) + "%";

    }

    if (gestureBar) {

        gestureBar.style.width =
            (gestureScore / 30 * 100) + "%";

    }

    // =================================
    // PERFORMANCE FEEDBACK
    // =================================

    const performanceLevel =
        document.getElementById(
            "performanceLevel"
        );

    const performanceMessage =
        document.getElementById(
            "performanceMessage"
        );

    if (
        performanceLevel &&
        performanceMessage
    ) {

        if (overallScore >= 80) {

            performanceLevel.innerText =
                "Excellent Performance 🌟";

            performanceMessage.innerText =
                "Your body language shows strong confidence and positive presentation skills.";

        }

        else if (overallScore >= 60) {

            performanceLevel.innerText =
                "Good Performance 👍";

            performanceMessage.innerText =
                "Your body language is good. A little improvement can make your presentation stronger.";

        }

        else if (overallScore >= 40) {

            performanceLevel.innerText =
                "Average Performance 🙂";

            performanceMessage.innerText =
                "Try to improve your posture, eye contact and hand movements.";

        }

        else {

            performanceLevel.innerText =
                "Needs Improvement ⚠️";

            performanceMessage.innerText =
                "Focus on maintaining good posture, eye contact and controlled gestures.";

        }

    }

}

// =====================================
// POSE DETECTION LOOP
// =====================================

async function detectPose() {

    if (!aiReady || !poseModel) {
        return;
    }

    if (!video || !video.srcObject) {
        return;
    }

    if (detecting) {
        return;
    }

    if (video.readyState < 2) {

        setTimeout(
            detectPose,
            300
        );

        return;
    }

    detecting = true;

    try {

        await poseModel.send({
            image: video
        });

    }
    catch (error) {

        console.error(
            "Pose detection error:",
            error
        );

    }

    detecting = false;

    if (video.srcObject) {

        setTimeout(
            detectPose,
            200
        );

    }

}
```
