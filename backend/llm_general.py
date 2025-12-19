"""General AI chat mode (non-grounded LLM responses)."""

# Reuse the shared Groq client configured in llm.py (loads from .env)
from llm import client


def general_chat(question: str) -> str:
    """General AI chat mode: answer using general knowledge, no grounding required."""
    prompt = f"""You are a helpful and knowledgeable AI assistant. Answer the user's question clearly, concisely, and accurately using your general knowledge.

Question: {question}

Answer:"""

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.7,
    )

    return response.choices[0].message.content
