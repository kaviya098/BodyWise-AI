// =====================================================
// BODYWISE AI
// REAL-TIME BODY LANGUAGE ANALYZER
// IMPROVED STABLE VERSION
// =====================================================

// =====================================================
// VIDEO
// =====================================================

const video = document.getElementById("video");

// =====================================================
// CANVAS
// =====================================================

const canvas = document.createElement("canvas");

canvas.width = 640;
canvas.height = 360;

canvas.style.display = "block";
canvas.style.margin = "15px auto";
canvas.style.borderRadius = "12px";

if (video && video.parentNode) {
    video.style.display = "none";
    video.parentNode.insertBefore(canvas, video.nextSibling);
}

const ctx = canvas.getContext("2d");

// =====================================================
// AI OBJECTS
// =====================================================

let poseModel = null;
let faceMesh = null;

let aiReady = false;
let faceReady = false;

let detecting = false;
let faceProcessing = false;

// =====================================================
// SCORES
// =====================================================

let postureScore = 0;
let eyeScore = 0;
let gestureScore = 0;

// =====================================================
// HAND HISTORY
// =====================================================

let previousLeftWrist = null;
let previousRightWrist = null;

// =====================================================
// RESULT HISTORY
// =====================================================

let postureHistory = [];
let gestureHistory = [];
let eyeHistory = [];

// Smaller history = faster response
const HISTORY_SIZE = 4;

// =====================================================
// FACE PROCESSING
// =====================================================

let lastFaceTime = 0;

const FACE_INTERVAL = 180;

// =====================================================
// HELPER
// =====================================================

function setText(id, text) {

    const element = document.getElementById(id);

    if (element) {
        element.innerText = text;
    }
}

// =====================================================
// DISTANCE
// =====================================================

function distance(a, b) {

    if (!a || !b) {
        return 0;
    }

    return Math.sqrt(
        Math.pow(a.x - b.x, 2) +
        Math.pow(a.y - b.y, 2)
    );
}

// =====================================================
// CLAMP
// =====================================================

function clamp(value, min, max) {

    return Math.max(
        min,
        Math.min(max, value)
    );
}

// =====================================================
// STABLE RESULT
// =====================================================

function stableValue(history, value) {

    history.push(value);

    if (history.length > HISTORY_SIZE) {
        history.shift();
    }

    const counts = {};

    history.forEach(item => {

        counts[item] =
            (counts[item] || 0) + 1;

    });

    let best = value;
    let highest = 0;

    Object.keys(counts).forEach(key => {

        if (counts[key] > highest) {

            highest = counts[key];
            best = key;

        }

    });

    return best;
}

// =====================================================
// CLEAR HISTORY
// =====================================================

function clearDetectionHistory() {

    postureHistory = [];
    gestureHistory = [];
    eyeHistory = [];

    previousLeftWrist = null;
    previousRightWrist = null;
}

// =====================================================
// EYE RATIO
// =====================================================

function eyeRatio(
    top,
    bottom,
    left,
    right
) {

    if (
        !top ||
        !bottom ||
        !left ||
        !right
    ) {
        return 0;
    }

    const vertical =
        distance(top, bottom);

    const horizontal =
        distance(left, right);

    if (horizontal === 0) {
        return 0;
    }

    return vertical / horizontal;
}

// =====================================================
// LOAD FACE MESH
// =====================================================

async function loadFaceMesh() {

    if (faceMesh) {
        return true;
    }

    if (typeof FaceMesh === "undefined") {

        console.error(
            "FaceMesh library not loaded."
        );

        setText(
            "eyeContact",
            "Face AI library not loaded ❌"
        );

        return false;
    }

    try {

        faceMesh = new FaceMesh({

            locateFile: function(file) {

                return (
                    "https://cdn.jsdelivr.net/npm/" +
                    "@mediapipe/face_mesh/" +
                    file
                );

            }

        });

        faceMesh.setOptions({

            maxNumFaces: 1,

            refineLandmarks: true,

            minDetectionConfidence: 0.55,

            minTrackingConfidence: 0.55

        });

        faceMesh.onResults(function(results) {

            processEyeResults(results);

        });

        faceReady = true;

        console.log(
            "Face Mesh Ready ✅"
        );

        return true;

    }

    catch (error) {

        console.error(
            "Face Mesh Error:",
            error
        );

        faceMesh = null;
        faceReady = false;

        return false;
    }
}

// =====================================================
// LOAD POSE MODEL
// =====================================================

async function loadPoseModel() {

    if (poseModel) {

        if (!faceReady) {
            await loadFaceMesh();
        }

        if (!detecting) {
            detectPose();
        }

        return;
    }

    if (typeof Pose === "undefined") {

        console.error(
            "MediaPipe Pose not loaded."
        );

        setText(
            "status",
            "Pose AI library not loaded ❌"
        );

        return;
    }

    try {

        setText(
            "status",
            "Loading AI model... 🤖"
        );

        poseModel = new Pose({

            locateFile: function(file) {

                return (
                    "https://cdn.jsdelivr.net/npm/" +
                    "@mediapipe/pose/" +
                    file
                );

            }

        });

        poseModel.setOptions({

            modelComplexity: 1,

            smoothLandmarks: true,

            enableSegmentation: false,

            minDetectionConfidence: 0.55,

            minTrackingConfidence: 0.55

        });

        poseModel.onResults(function(results) {

            drawPose(results);

        });

        await loadFaceMesh();

        aiReady = true;

        setText(
            "status",
            "AI Ready - Detecting... 🤖"
        );

        console.log(
            "BodyWise AI Ready ✅"
        );

        detectPose();

    }

    catch (error) {

        console.error(
            "MediaPipe Error:",
            error
        );

        aiReady = false;

        setText(
            "status",
            "AI model could not load ❌"
        );
    }
}

// =====================================================
// DRAW POSE
// =====================================================

function drawPose(results) {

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

    // =================================================
    // BODY NOT DETECTED
    // =================================================

    if (
        !results.poseLandmarks ||
        results.poseLandmarks.length === 0
    ) {

        postureScore = 0;
        gestureScore = 0;

        clearDetectionHistory();

        setText(
            "status",
            "Move into camera view 👤"
        );

        setText(
            "posture",
            "Body not detected ⚠️"
        );

        setText(
            "gestures",
            "Hands not detected ⚠️"
        );

        updateOverallScore();

        return;
    }

    const lm = results.poseLandmarks;

    // =================================================
    // DRAW SKELETON
    // =================================================

    if (
        typeof drawConnectors === "function" &&
        typeof POSE_CONNECTIONS !== "undefined"
    ) {

        drawConnectors(
            ctx,
            lm,
            POSE_CONNECTIONS,
            {
                color: "#00FF66",
                lineWidth: 3
            }
        );

    }

    if (
        typeof drawLandmarks === "function"
    ) {

        drawLandmarks(
            ctx,
            lm,
            {
                color: "#FF3B30",
                radius: 3
            }
        );

    }

    // =================================================
    // LANDMARKS
    // =================================================

    const nose = lm[0];

    const leftShoulder = lm[11];
    const rightShoulder = lm[12];

    const leftElbow = lm[13];
    const rightElbow = lm[14];

    const leftWrist = lm[15];
    const rightWrist = lm[16];

    const leftHip = lm[23];
    const rightHip = lm[24];

    // =================================================
    // POSTURE
    // =================================================

    analyzePosture(
        nose,
        leftShoulder,
        rightShoulder,
        leftHip,
        rightHip
    );

    // =================================================
    // GESTURES
    // =================================================

    analyzeGestures(
        leftWrist,
        rightWrist,
        leftElbow,
        rightElbow,
        leftShoulder,
        rightShoulder
    );

    // =================================================
    // FACE
    // =================================================

    runFaceDetection();

    // =================================================
    // SCORE
    // =================================================

    updateOverallScore();

    setText(
        "status",
        "AI Body Detected ✅"
    );
}

// =====================================================
// POSTURE ANALYSIS
// =====================================================

function analyzePosture(
    nose,
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip
) {

    if (
        !leftShoulder ||
        !rightShoulder
    ) {

        postureScore = 0;

        setText(
            "posture",
            "Shoulders not detected ⚠️"
        );

        return;
    }

    // =================================================
    // VISIBILITY
    // =================================================

    const shoulderVisibility =
        Math.min(
            leftShoulder.visibility || 0,
            rightShoulder.visibility || 0
        );

    if (shoulderVisibility < 0.35) {

        postureScore = 15;

        setText(
            "posture",
            "Move fully into camera view 📷"
        );

        return;
    }

    // =================================================
    // SHOULDER WIDTH
    // =================================================

    const shoulderWidth =
        distance(
            leftShoulder,
            rightShoulder
        );

    if (shoulderWidth < 0.06) {

        postureScore = 15;

        setText(
            "posture",
            "Move slightly closer to camera 📷"
        );

        return;
    }

    // =================================================
    // SHOULDER CENTER
    // =================================================

    const shoulderCenterX =
        (
            leftShoulder.x +
            rightShoulder.x
        ) / 2;

    const shoulderCenterY =
        (
            leftShoulder.y +
            rightShoulder.y
        ) / 2;

    // =================================================
    // SHOULDER TILT
    // =================================================

    const shoulderTilt =
        Math.abs(
            leftShoulder.y -
            rightShoulder.y
        ) / shoulderWidth;

    // =================================================
    // BODY CENTER / HIP
    // =================================================

    let hipWidth = 0;
    let hipCenterX = shoulderCenterX;
    let hipCenterY = shoulderCenterY;

    if (leftHip && rightHip) {

        hipWidth =
            distance(
                leftHip,
                rightHip
            );

        hipCenterX =
            (
                leftHip.x +
                rightHip.x
            ) / 2;

        hipCenterY =
            (
                leftHip.y +
                rightHip.y
            ) / 2;
    }

    // =================================================
    // BODY TURN DETECTION
    //
    // When person turns left/right,
    // projected shoulder width becomes smaller.
    // We should NOT call this shoulder tilt.
    // =================================================

    let turnedSideways = false;

    if (
        hipWidth > 0 &&
        shoulderWidth > 0
    ) {

        const widthRatio =
            shoulderWidth /
            hipWidth;

        if (widthRatio < 0.72) {
            turnedSideways = true;
        }
    }

    // =================================================
    // BODY LEAN
    // =================================================

    let bodyLean = 0;

    if (leftHip && rightHip) {

        bodyLean =
            Math.abs(
                shoulderCenterX -
                hipCenterX
            ) /
            Math.max(
                shoulderWidth,
                0.01
            );
    }

    // =================================================
    // FORWARD / BACKWARD LEAN
    //
    // Uses body vertical proportions.
    // =================================================

    let verticalLean = 0;

    if (leftHip && rightHip && nose) {

        const bodyHeight =
            Math.abs(
                hipCenterY -
                nose.y
            );

        const shoulderToHip =
            Math.abs(
                hipCenterY -
                shoulderCenterY
            );

        if (bodyHeight > 0) {

            verticalLean =
                shoulderToHip /
                bodyHeight;
        }
    }

    // =================================================
    // HEAD OFFSET
    // =================================================

    let headOffset = 0;

    if (nose) {

        headOffset =
            Math.abs(
                nose.x -
                shoulderCenterX
            ) /
            Math.max(
                shoulderWidth,
                0.01
            );
    }

    // =================================================
    // CLASSIFICATION
    // =================================================

    let result = "GOOD";

    // Side turning gets priority.
    // It should not be incorrectly reported
    // as shoulder tilt.

    if (turnedSideways) {

        result = "TURNED";

    }

    else if (shoulderTilt > 0.28) {

        result = "SHOULDER";

    }

    else if (bodyLean > 0.45) {

        result = "LEAN";

    }

    else if (
        headOffset > 0.55
    ) {

        result = "HEAD";

    }

    else if (
        verticalLean < 0.16 ||
        verticalLean > 0.58
    ) {

        result = "LEAN";

    }

    const stable =
        stableValue(
            postureHistory,
            result
        );

    // =================================================
    // OUTPUT
    // =================================================

    if (stable === "TURNED") {

        postureScore = 28;

        setText(
            "posture",
            "Turn Toward Camera ↔️"
        );

    }

    else if (stable === "SHOULDER") {

        postureScore = 26;

        setText(
            "posture",
            "Shoulder Tilt Detected ⚠️"
        );

    }

    else if (stable === "LEAN") {

        postureScore = 26;

        setText(
            "posture",
            "Body Leaning — Sit Upright ⚠️"
        );

    }

    else if (stable === "HEAD") {

        postureScore = 30;

        setText(
            "posture",
            "Head Position Needs Improvement ⚠️"
        );

    }

    else {

        postureScore = 40;

        setText(
            "posture",
            "Good Posture ✅"
        );
    }
}

// =====================================================
// HAND / GESTURE ANALYSIS
// =====================================================

function analyzeGestures(
    leftWrist,
    rightWrist,
    leftElbow,
    rightElbow,
    leftShoulder,
    rightShoulder
) {

    if (
        !leftWrist &&
        !rightWrist
    ) {

        gestureScore = 0;

        setText(
            "gestures",
            "Hands not detected ⚠️"
        );

        return;
    }

    // =================================================
    // HAND RAISED
    // =================================================

    let leftRaised = false;
    let rightRaised = false;

    if (
        leftWrist &&
        leftShoulder &&
        leftWrist.y <
        leftShoulder.y - 0.05
    ) {

        leftRaised = true;
    }

    if (
        rightWrist &&
        rightShoulder &&
        rightWrist.y <
        rightShoulder.y - 0.05
    ) {

        rightRaised = true;
    }

    // =================================================
    // MOVEMENT
    // =================================================

    let leftMovement = 0;
    let rightMovement = 0;

    if (
        leftWrist &&
        previousLeftWrist
    ) {

        leftMovement =
            distance(
                leftWrist,
                previousLeftWrist
            );
    }

    if (
        rightWrist &&
        previousRightWrist
    ) {

        rightMovement =
            distance(
                rightWrist,
                previousRightWrist
            );
    }

    // =================================================
    // SAVE POSITIONS
    // =================================================

    if (leftWrist) {

        previousLeftWrist = {
            x: leftWrist.x,
            y: leftWrist.y
        };

    }

    if (rightWrist) {

        previousRightWrist = {
            x: rightWrist.x,
            y: rightWrist.y
        };

    }

    // =================================================
    // MOVEMENT
    // =================================================

    const movementDetected =
        leftMovement > 0.018 ||
        rightMovement > 0.018;

    let result = "CONTROLLED";

    if (movementDetected) {

        result = "MOVING";

    }

    else if (
        leftRaised ||
        rightRaised
    ) {

        result = "RAISED";

    }

    const stable =
        stableValue(
            gestureHistory,
            result
        );

    // =================================================
    // OUTPUT
    // =================================================

    if (stable === "MOVING") {

        gestureScore = 30;

        setText(
            "gestures",
            "Good Hand Movement 🙌"
        );

    }

    else if (stable === "RAISED") {

        gestureScore = 25;

        setText(
            "gestures",
            "Hand Raised 🙋"
        );

    }

    else {

        gestureScore = 20;

        setText(
            "gestures",
            "Controlled Hand Movement 👍"
        );
    }
}

// =====================================================
// FACE DETECTION
// =====================================================

function runFaceDetection() {

    if (
        !faceReady ||
        !faceMesh ||
        !video
    ) {
        return;
    }

    if (!video.srcObject) {
        return;
    }

    if (video.readyState < 2) {
        return;
    }

    const now = Date.now();

    if (
        now - lastFaceTime <
        FACE_INTERVAL
    ) {
        return;
    }

    if (faceProcessing) {
        return;
    }

    lastFaceTime = now;

    sendFaceFrame();
}

// =====================================================
// SEND FACE FRAME
// =====================================================

async function sendFaceFrame() {

    if (faceProcessing) {
        return;
    }

    faceProcessing = true;

    try {

        await faceMesh.send({
            image: video
        });

    }

    catch (error) {

        console.error(
            "Face detection error:",
            error
        );

    }

    finally {

        faceProcessing = false;
    }
}

// =====================================================
// EYE / FACE ANALYSIS
// =====================================================

function processEyeResults(results) {

    // =================================================
    // NO FACE
    // =================================================

    if (
        !results ||
        !results.multiFaceLandmarks ||
        results.multiFaceLandmarks.length === 0
    ) {

        eyeScore = 0;

        setText(
            "eyeContact",
            "Face not detected ⚠️"
        );

        updateOverallScore();

        return;
    }

    const face =
        results.multiFaceLandmarks[0];

    if (
        !face ||
        face.length < 468
    ) {

        eyeScore = 0;

        setText(
            "eyeContact",
            "Face not detected ⚠️"
        );

        return;
    }

    // =================================================
    // EYE OPEN DETECTION
    // =================================================

    const leftEyeRatio =
        eyeRatio(
            face[159],
            face[145],
            face[33],
            face[133]
        );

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

    // Slightly conservative threshold.
    // Avoids marking normal blinking as closed.
    const eyesOpen =
        averageEyeRatio > 0.145;

    if (!eyesOpen) {

        eyeScore = 5;

        setText(
            "eyeContact",
            "Eyes Closed / Blinking 😴"
        );

        return;
    }

    // =================================================
    // FACE LANDMARKS
    // =================================================

    const leftEyeOuter = face[33];
    const leftEyeInner = face[133];

    const rightEyeInner = face[362];
    const rightEyeOuter = face[263];

    const leftEyeTop = face[159];
    const leftEyeBottom = face[145];

    const rightEyeTop = face[386];
    const rightEyeBottom = face[374];

    const nose = face[1];

    // =================================================
    // IRIS LANDMARKS
    //
    // refineLandmarks = true
    //
    // 468 = left iris center
    // 473 = right iris center
    // =================================================

    const leftIris =
        face[468];

    const rightIris =
        face[473];

    // =================================================
    // FACE WIDTH
    // =================================================

    const faceWidth =
        distance(
            leftEyeOuter,
            rightEyeOuter
        );

    if (faceWidth < 0.01) {

        eyeScore = 10;

        setText(
            "eyeContact",
            "Move face toward camera 📷"
        );

        return;
    }

    // =================================================
    // EYE GAZE
    // =================================================

    let horizontalGaze = 0;
    let verticalGaze = 0;

    if (
        leftIris &&
        rightIris
    ) {

        // ---------------------------------------------
        // LEFT EYE
        // ---------------------------------------------

        const leftEyeWidth =
            distance(
                leftEyeOuter,
                leftEyeInner
            );

        const leftEyeHeight =
            distance(
                leftEyeTop,
                leftEyeBottom
            );

        let leftHorizontal = 0.5;
        let leftVertical = 0.5;

        if (leftEyeWidth > 0) {

            leftHorizontal =
                distance(
                    leftEyeOuter,
                    leftIris
                ) /
                leftEyeWidth;
        }

        if (leftEyeHeight > 0) {

            leftVertical =
                distance(
                    leftEyeTop,
                    leftIris
                ) /
                leftEyeHeight;
        }

        // ---------------------------------------------
        // RIGHT EYE
        // ---------------------------------------------

        const rightEyeWidth =
            distance(
                rightEyeInner,
                rightEyeOuter
            );

        const rightEyeHeight =
            distance(
                rightEyeTop,
                rightEyeBottom
            );

        let rightHorizontal = 0.5;
        let rightVertical = 0.5;

        if (rightEyeWidth > 0) {

            rightHorizontal =
                distance(
                    rightEyeInner,
                    rightIris
                ) /
                rightEyeWidth;
        }

        if (rightEyeHeight > 0) {

            rightVertical =
                distance(
                    rightEyeTop,
                    rightIris
                ) /
                rightEyeHeight;
        }

        // ---------------------------------------------
        // HORIZONTAL
        // ---------------------------------------------

        horizontalGaze =
            (
                leftHorizontal +
                rightHorizontal
            ) / 2;

        // ---------------------------------------------
        // VERTICAL
        // ---------------------------------------------

        verticalGaze =
            (
                leftVertical +
                rightVertical
            ) / 2;
    }

    // =================================================
    // HEAD DIRECTION
    // =================================================

    const eyeLineY =
        (
            leftEyeOuter.y +
            rightEyeOuter.y
        ) / 2;

    const noseVertical =
        nose.y -
        eyeLineY;

    // =================================================
    // FACE CENTER
    // =================================================

    const faceCenterX =
        (
            leftEyeOuter.x +
            rightEyeOuter.x
        ) / 2;

    const noseHorizontal =
        (
            nose.x -
            faceCenterX
        ) / faceWidth;

    // =================================================
    // DETECT LOOKING LEFT / RIGHT
    // =================================================

    let lookingSideways = false;

    // Iris is more reliable than nose alone.
    if (
        horizontalGaze < 0.30 ||
        horizontalGaze > 0.70
    ) {

        lookingSideways = true;
    }

    // Head turned strongly
    if (
        Math.abs(noseHorizontal) > 0.20
    ) {

        lookingSideways = true;
    }

    // =================================================
    // DETECT LOOKING DOWN
    // =================================================

    let lookingDown = false;

    // Iris moved toward lower part of eye
    if (
        verticalGaze > 0.68
    ) {

        lookingDown = true;
    }

    // Head is physically lowered.
    //
    // Important:
    // This prevents "looking down" from being
    // incorrectly reported as good eye contact.
    if (
        noseVertical > 0.48
    ) {

        lookingDown = true;
    }

    // =================================================
    // DETECT LOOKING UP
    // =================================================

    let lookingUp = false;

    if (
        verticalGaze < 0.28
    ) {

        lookingUp = true;
    }

    // =================================================
    // FINAL CLASSIFICATION
    // =================================================

    let result = "LOOKING";

    if (lookingDown) {

        result = "DOWN";

    }

    else if (lookingSideways) {

        result = "SIDE";

    }

    else if (lookingUp) {

        result = "UP";

    }

    else {

        result = "LOOKING";
    }

    const stable =
        stableValue(
            eyeHistory,
            result
        );

    // =================================================
    // SCORE
    // =================================================

    if (stable === "LOOKING") {

        eyeScore = 30;

        setText(
            "eyeContact",
            "Good Eye Contact 👀 ✅"
        );

    }

    else if (stable === "DOWN") {

        eyeScore = 10;

        setText(
            "eyeContact",
            "Looking Down — Look at Camera 👇"
        );

    }

    else if (stable === "SIDE") {

        eyeScore = 15;

        setText(
            "eyeContact",
            "Looking Away — Face Camera ↔️"
        );

    }

    else if (stable === "UP") {

        eyeScore = 15;

        setText(
            "eyeContact",
            "Looking Up — Maintain Eye Contact 👆"
        );

    }

    updateOverallScore();
}

// =====================================================
// OVERALL SCORE
// =====================================================

function updateOverallScore() {

    let total =
        postureScore +
        eyeScore +
        gestureScore;

    total =
        clamp(
            Math.round(total),
            0,
            100
        );

    // =================================================
    // OVERALL
    // =================================================

    setText(
        "overallScore",
        total + " /100"
    );

    // =================================================
    // MESSAGE
    // =================================================

    if (total >= 80) {

        setText(
            "overallMessage",
            "Excellent body language! 🌟 Keep it up!"
        );

    }

    else if (total >= 60) {

        setText(
            "overallMessage",
            "Good body language. Keep improving. 👍"
        );

    }

    else if (total >= 40) {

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

    // =================================================
    // SCORE TEXT
    // =================================================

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

    // =================================================
    // PROGRESS BARS
    // =================================================

    const postureBar =
        document.getElementById(
            "postureBar"
        );

    const eyeBar =
        document.getElementById(
            "eyeBar"
        );

    const gestureBar =
        document.getElementById(
            "gestureBar"
        );

    if (postureBar) {

        postureBar.style.width =
            (
                postureScore /
                40 *
                100
            ) + "%";
    }

    if (eyeBar) {

        eyeBar.style.width =
            (
                eyeScore /
                30 *
                100
            ) + "%";
    }

    if (gestureBar) {

        gestureBar.style.width =
            (
                gestureScore /
                30 *
                100
            ) + "%";
    }

    // =================================================
    // PERFORMANCE
    // =================================================

    const level =
        document.getElementById(
            "performanceLevel"
        );

    const message =
        document.getElementById(
            "performanceMessage"
        );

    if (
        !level ||
        !message
    ) {
        return;
    }

    if (total >= 80) {

        level.innerText =
            "Excellent Performance 🌟";

        message.innerText =
            "Your body language shows strong confidence and positive presentation skills.";

    }

    else if (total >= 60) {

        level.innerText =
            "Good Performance 👍";

        message.innerText =
            "Your body language is good. A little improvement can make your presentation stronger.";

    }

    else if (total >= 40) {

        level.innerText =
            "Average Performance 🙂";

        message.innerText =
            "Try to improve your posture, eye contact and hand movements.";

    }

    else {

        level.innerText =
            "Needs Improvement ⚠️";

        message.innerText =
            "Focus on maintaining good posture, eye contact and controlled gestures.";
    }
}

// =====================================================
// MAIN DETECTION LOOP
// =====================================================

async function detectPose() {

    if (
        !aiReady ||
        !poseModel
    ) {
        return;
    }

    if (
        !video ||
        !video.srcObject
    ) {

        setTimeout(
            detectPose,
            500
        );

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

    finally {

        detecting = false;
    }

    if (video.srcObject) {

        setTimeout(
            detectPose,
            100
        );
    }
}

// =====================================================
// INITIAL DISPLAY
// =====================================================

setText(
    "status",
    "Ready to start camera 📷"
);

setText(
    "posture",
    "Waiting for body..."
);

setText(
    "eyeContact",
    "Waiting for face..."
);

setText(
    "gestures",
    "Waiting for hands..."
);

// =====================================================
// INITIAL SCORE
// =====================================================

updateOverallScore();

// =====================================================
// START AI
// =====================================================

loadPoseModel();

console.log(
    "BodyWise AI - Improved pose.js loaded ✅"
);