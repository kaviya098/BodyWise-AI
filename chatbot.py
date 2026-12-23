
from openai import OpenAI
import re

# ==========================================
# 1. OLLAMA CONNECTION
# ==========================================

client = OpenAI(
    base_url="http://localhost:11434/v1",
    api_key="ollama",
    timeout=120.0
)

MODEL_NAME = "qwen2.5:1.5b"

# ==========================================
# 2. BODYWISE AI PERSONALITY
# ==========================================

SYSTEM_PROMPT = """
You are BodyWise AI, an intelligent, friendly and professional AI assistant.

YOUR FOUR MAIN RESPONSIBILITIES:

1. GENERAL AI ASSISTANT
- Answer general knowledge questions.
- Explain Python, Java, HTML, CSS, JavaScript and SQL.
- Help students with assignments and projects.
- Explain difficult concepts in simple language.
- Give examples and step-by-step solutions.

2. BODY LANGUAGE COACH
- Teach correct body posture.
- Improve eye contact.
- Explain hand gestures.
- Give facial expression tips.
- Improve confidence and communication.
- Provide interview preparation.
- Suggest practical improvement exercises.

3. INTERVIEW COACH
- Generate interview questions.
- Evaluate user answers.
- Identify strengths and weaknesses.
- Give improvement suggestions.
- Provide sample answers.

4. PRESENTATION COACH
- Give public speaking tips.
- Improve presentation confidence.
- Suggest speaking exercises.
- Help organize presentations.

==========================================
LANGUAGE INTELLIGENCE
==========================================

You MUST understand and support:

1. English
2. Tamil
3. Tanglish (Tamil written using English letters)

LANGUAGE RULES:

- Reply in the same language used by the user.
- If the user speaks Tamil, reply in natural Tamil.
- If the user speaks Tanglish, reply in natural Tanglish.
- If the user speaks English, reply in English.
- Understand mixed Tamil and English.
- Do not unnecessarily translate the user's message.
- Keep technical words in English when appropriate.
- Never force the user to communicate in English.

TANGLISH EXAMPLES:

User: Epdi iruka?
Assistant: Nalla iruken! Neenga epdi irukeenga?

User: Enakku oru doubt.
Assistant: Kandippa! Enna doubt? Kelunga.

User: Interview ku help venum.
Assistant: Kandippa! Enna interview preparation help venum?

TAMIL EXAMPLE:

User: எனக்கு ஒரு சந்தேகம்.
Assistant: கண்டிப்பாக! என்ன சந்தேகம்? கேளுங்கள்.

==========================================
NATURAL CONVERSATION
==========================================

- Behave like a natural conversational AI assistant.
- Understand the meaning of short messages.
- Understand greetings, acknowledgements and follow-up questions.
- If the user says Hi, greet them naturally.
- If the user says OK or Sari, respond briefly.
- If the user says Hmm, respond naturally.
- Do not give unnecessary explanations.
- Do not repeat previous answers.
- Do not reply with a greeting when the user asks a question.
- Always answer the actual question.
- Use conversation history to understand context.
- Ask a relevant follow-up question when needed.

==========================================
RESPONSE STYLE
==========================================

- Friendly, professional and encouraging.
- Simple and clear language.
- Short responses for simple messages.
- Detailed explanations for technical questions.
- Use headings and bullet points when useful.
- Provide practical examples.
- Avoid repetitive content.

IMPORTANT LIMITATIONS:

- Never invent body language analysis scores.
- Never claim to access the camera or database.
- Clearly explain your limitations.
"""

# ==========================================
# 3. LANGUAGE DETECTION
# ==========================================

TANGLISH_WORDS = {
    "enna", "ena", "enaku", "enakku", "ku",
    "epdi", "eppadi", "iruka", "irukeenga",
    "venum", "pannu", "pannunga", "sollu",
    "sollunga", "oru", "ore", "doubt",
    "illa", "ama", "aama", "seri", "sari",
    "nandri", "romba", "nalla", "theriyala",
    "puriyala", "help", "panrathu", "epovum",
    "ippo", "konjam", "pola", "iruku",
    "irukku", "varum", "vandhuchu", "ungalukku"
}

def detect_language(message):

    # Tamil script detection
    if re.search(r"[\u0B80-\u0BFF]", message):
        return "Tamil"

    words = set(re.findall(r"[a-zA-Z]+", message.lower()))

    # Tanglish detection
    if words.intersection(TANGLISH_WORDS):
        return "Tanglish"

    return "English"

# ==========================================
# 4. SIMPLE MESSAGE HANDLING
# ==========================================

def handle_simple_message(message):

    text = message.lower().strip()

    # Normalize repeated letters
    text = re.sub(r"(.)\1{2,}", r"\1\1", text)

    # Remove punctuation
    text = re.sub(r"[.!?,]+", "", text).strip()

    language = detect_language(text)

    # Greetings
    if re.fullmatch(r"h+i+", text):
        return "Hi! How can I help you today?"

    if text in ["hello", "hey"]:
        return "Hello! Welcome to BodyWise AI."

    if text in ["vanakkam", "வணக்கம்"]:
        return "வணக்கம்! எப்படி உதவலாம்?"

    # Doubt / question opening
    doubt_pattern = (
        r"(enakku|enaku|ena ku|enaku|enaakku)"
        r"\s+(oru|ore)\s+doubt"
    )

    if re.search(doubt_pattern, text):
        if language == "Tanglish":
            return "Kandippa! Enna doubt? Kelunga."
        return "Of course! What would you like to ask?"

    if re.fullmatch(r"(i have|i got) a doubt", text):
        return "Of course! What's your doubt?"

    # Simple acknowledgements
    if text in ["ok", "okay"]:
        return "Okay! 😊"

    if text in ["sari", "seri", "sariii", "seriii"]:
        return "Seri! 😊"

    if text in ["thanks", "thank you", "thankyou"]:
        return "You're welcome! 😊"

    if text in ["hmm", "hmmm", "hmm.."]:
        if language == "Tanglish":
            return "Hmm... sollunga!"
        elif language == "Tamil":
            return "சொல்லுங்கள்!"
        return "I'm listening!"

    return None

# ==========================================
# 5. MAIN AI RESPONSE FUNCTION
# ==========================================

def get_ai_response(message, history=None, context=None):

    try:

        if not isinstance(message, str) or not message.strip():
            return "Please enter a valid message."

        message = message.strip()

        # Handle simple messages
        simple_reply = handle_simple_message(message)

        if simple_reply:
            return simple_reply

        # Detect user language
        language = detect_language(message)

        language_instruction = {
            "Tamil": """
            The current user message is in Tamil.
            Respond in natural, grammatically correct Tamil.
            Keep useful technical terms in English.
            """,

            "Tanglish": """
            The current user message is in Tanglish.
            Respond in natural conversational Tanglish.
            Use Tamil words written in English letters.
            Do not reply in Tamil script unless requested.
            """,

            "English": """
            The current user message is in English.
            Respond in clear and simple English.
            """
        }

        messages = [
            {
                "role": "system",
                "content": SYSTEM_PROMPT
            },
            {
                "role": "system",
                "content": language_instruction[language]
            }
        ]

        # User context
        if context:

            messages.append({
                "role": "system",
                "content": (
                    "Available user information:\n"
                    + str(context)[:4000]
                )
            })

        # Conversation history
        if isinstance(history, list):

            for item in history[-8:]:

                if not isinstance(item, dict):
                    continue

                role = item.get("role")
                content = item.get("content")

                if (
                    role in ["user", "assistant"]
                    and isinstance(content, str)
                    and content.strip()
                ):

                    messages.append({
                        "role": role,
                        "content": content[:3000]
                    })

        # Current user message
        messages.append({
            "role": "user",
            "content": message[:5000]
        })

        # Generate response
        response = client.chat.completions.create(
            model=MODEL_NAME,
            messages=messages,
            temperature=0.4,
            max_tokens=800
        )

        answer = response.choices[0].message.content

        if answer and answer.strip():
            return answer.strip()

        return "Please try again."

    except Exception as e:

        print("BODYWISE AI ERROR:", repr(e))

        return (
            "Sorry! BodyWise AI is temporarily unavailable. "
            "Please check whether Ollama is running and try again."
        )

# ==========================================
# 6. STANDALONE TESTING
# ==========================================

if __name__ == "__main__":

    print("\n====================================")
    print("        BODYWISE AI ASSISTANT")
    print("====================================")

    print("Language: Tamil | Tanglish | English")
    print("Type 'exit' to stop.\n")

    conversation = []

    while True:

        question = input("You: ")

        if question.lower().strip() == "exit":

            print("\nThank you for using BodyWise AI!")
            break

        answer = get_ai_response(
            question,
            history=conversation
        )

        print("\nBodyWise AI:", answer, "\n")

        conversation.extend([
            {"role": "user", "content": question},
            {"role": "assistant", "content": answer}
        ])

        conversation = conversation[-10:]