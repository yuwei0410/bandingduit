from app.split import split


def test_short_paragraphs_are_joined() -> None:
    assert split("One.\n\nTwo.") == ["One.\n\nTwo."]


def test_paragraphs_that_do_not_fit_together_stay_whole() -> None:
    first, second = "a" * 600, "b" * 600
    assert split(f"{first}\n\n{second}") == [first, second]


def test_split_keeps_every_word() -> None:
    sentence = "Interest is worked out day by day on what you owe. "
    paragraphs = [(sentence * count).strip() for count in (3, 30, 1, 25, 60, 12, 20)]
    text = "\n\n".join(paragraphs)[:8000]
    passages = split(text)
    assert " ".join(passages).split() == text.split()
    assert len(passages) <= 17
    assert max(map(len, passages)) <= 1000


def test_a_long_paragraph_is_cut_after_a_sentence() -> None:
    text = "x" * 500 + ". " + "y" * 700 + "."
    assert split(text) == ["x" * 500 + ".", "y" * 700 + "."]


def test_text_without_sentences_is_cut_between_words() -> None:
    assert split("word " * 300) == [("word " * 200).strip(), ("word " * 100).strip()]
    assert split("z" * 1500) == ["z" * 1000, "z" * 500]


def test_empty_text_has_no_passages() -> None:
    assert split(" \n\n ") == []
