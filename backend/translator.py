from llm import client


def translate_to_english(text: str, source_language: str | None = None) -> str:
    """
    Translate arbitrary input text to English.
    - Preserve meaning, tone, and formatting where reasonable.
    - Do not add explanations, notes, or preambles.
    - If the input is already English, return it unchanged.
    - Output ONLY the translated text.
    """
    lang_hint = f"(source language: {source_language})" if source_language else ""
    prompt = f"""You are a professional translator. Translate the following text to English {lang_hint}.

Requirements:
- Preserve original meaning and important domain terms.
- Do not add extra commentary or metadata.
- Return ONLY the translated text.

Text:
{text}
"""
    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.2
    )
    return response.choices[0].message.content.strip()
