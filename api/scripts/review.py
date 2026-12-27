"""Prepares the stored answers for blind evaluation by people and by judge models.

It calls no model: it reads the records of evals/run_experiment.py and writes the files.
"""

import argparse
import csv
import json
import random
import sys
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from html import escape
from pathlib import Path
from typing import Any, ClassVar, NamedTuple, Self

import yaml

from app.config import CLASSIFIER, FIXED_SHORT, RAG
from app.corpus import GUIDE, Chunk, Corpus
from app.rag.evaluate import Case
from app.rag.schema import RIGHT, RIGHT_IDS
from scripts.analysis import Comparison
from scripts.completeness import Plan
from scripts.judgment import Judgment
from scripts.records import Record


@dataclass(frozen=True)
class Site:
    """The texts the site adds to an answer, so that people and judges read what a user would."""

    CONTENT: ClassVar[Path] = Corpus.ROOT.parent / "src" / "content"

    titles: dict[str, str]
    requests: dict[str, str]
    deadlines: dict[str, str]

    @classmethod
    def load(cls, content: Path = CONTENT) -> Self:
        deadlines = yaml.safe_load((content / "deadlines.yaml").read_text(encoding="utf-8"))
        return cls(
            titles={r: cls._meta(content / "rights" / f"{r}.md")["title"] for r in RIGHT_IDS},
            requests={
                r: cls._meta(content / "templates" / f"{r}.md")["default_request"]
                for r in RIGHT_IDS
            },
            deadlines={r: d["label"] for d in deadlines for r in d.get("rights", [])},
        )

    @staticmethod
    def _meta(path: Path) -> dict[str, Any]:
        match = Chunk.FRONTMATTER.match(path.read_text(encoding="utf-8"))
        if match is None:
            raise ValueError(f"{path.name}: missing frontmatter")
        meta: dict[str, Any] = yaml.safe_load(match[1])
        return meta

    def answer(self, record: Record) -> "Answer":
        right = str(record.predicted_right)
        articles = dict.fromkeys(g["article"] for g in record.answer["grounds"])
        return Answer(
            right=self.titles[right],
            explanation=record.answer["explanation"],
            grounds=", ".join(articles),
            deadline=self.deadlines.get(right),
            request=record.answer["suggested_request"] or self.requests[right],
        )


class Answer(NamedTuple):
    """An answer as the site shows it, without what is folded or differs by architecture."""

    right: str
    explanation: str
    grounds: str
    deadline: str | None
    request: str

    @property
    def lines(self) -> list[tuple[str, str]]:
        fields = [
            ("Te corresponde", self.right),
            ("Explicación", self.explanation),
            ("Fundamento legal", self.grounds),
            ("Plazo de respuesta de la empresa", self.deadline),
            ("Lo que le pedirías a la empresa", self.request),
        ]
        return [(label, value) for label, value in fields if value]

    @property
    def text(self) -> str:
        return "\n\n".join(f"{label}: {value}" for label, value in self.lines)


@dataclass(frozen=True)
class Material:
    """The first run of every right case, by case and architecture."""

    ARCHITECTURES: ClassVar[tuple[str, ...]] = (CLASSIFIER, FIXED_SHORT, RAG)
    FIRST_RUN: ClassVar[int] = 0

    cases: dict[str, Case]
    records: dict[str, dict[str, Record]]
    site: Site
    seed: int

    @classmethod
    def of(cls, records: Iterable[Record], cases: Iterable[Case], site: Site, seed: int) -> Self:
        by_case: dict[str, dict[str, Record]] = defaultdict(dict)
        for r in records:
            if r.run_id == cls.FIRST_RUN and r.expected_kind == RIGHT:
                by_case[r.case_id][r.architecture] = r
        return cls({c.id: c for c in cases}, dict(by_case), site, seed)

    def chance(self, purpose: str) -> random.Random:
        """An independent, repeatable source of chance for each use."""
        return random.Random(f"{self.seed}-{purpose}")  # noqa: S311

    def answer(self, case_id: str, architecture: str) -> Answer:
        return self.site.answer(self.records[case_id][architecture])

    def sample(self, per_right: int) -> list[str]:
        """Cases of each right that both compared architectures classified as expected."""
        chance = self.chance("sample")
        chosen: list[str] = []
        for right in RIGHT_IDS:
            pool = sorted(
                case
                for case, by_name in self.records.items()
                if self.cases[case].expected_right == right
                and by_name[CLASSIFIER].correct
                and by_name[RAG].correct
            )
            chosen += chance.sample(pool, per_right)
        return chosen


@dataclass(frozen=True)
class Form:
    """The page one person answers, and which architecture was behind each letter."""

    TEMPLATE: ClassVar[Path] = Corpus.ROOT.parent / "evals" / "review" / "form.html"
    PER_RIGHT: ClassVar[int] = 2
    QUESTIONS: ClassVar[dict[str, str]] = {
        "understand": "¿Cuál respuesta te permite entender mejor tu situación?",
        "ask": "¿Cuál te deja más claro qué puedes solicitar a la empresa?",
    }
    CHOICES: ClassVar[dict[str, str]] = {
        "A": "La A",
        "B": "La B",
        "igual": "Ambas por igual",
        "ninguna": "Ninguna",
    }

    number: int
    order: list[tuple[str, str, str]]
    """Case, architecture shown as A and architecture shown as B."""

    @classmethod
    def of(cls, material: Material, number: int) -> Self:
        """Cases in random order; each architecture is A in half of them."""
        chance = material.chance(f"form-{number}")
        cases = material.sample(cls.PER_RIGHT)
        chance.shuffle(cases)
        half = len(cases) // 2
        sides = [(CLASSIFIER, RAG)] * half + [(RAG, CLASSIFIER)] * (len(cases) - half)
        chance.shuffle(sides)
        return cls(number, [(case, a, b) for case, (a, b) in zip(cases, sides, strict=True)])

    def page(self, material: Material) -> str:
        cases = [
            self._case(
                position,
                material.cases[case].description,
                {"A": material.answer(case, a), "B": material.answer(case, b)},
            )
            for position, (case, a, b) in enumerate(self.order, start=1)
        ]
        page = self.TEMPLATE.read_text(encoding="utf-8")
        fills = {"form": self.number, "count": len(cases), "cases": "\n".join(cases)}
        for name, value in fills.items():
            page = page.replace(f"{{{name}}}", str(value))
        return page

    @classmethod
    def _case(cls, position: int, description: str, answers: dict[str, Answer]) -> str:
        shown = "".join(
            f'<div class="answer"><h3>Respuesta {letter}</h3>'
            + "".join(
                f'<p><span class="label">{label}:</span> {escape(value)}</p>'
                for label, value in answer.lines
            )
            + "</div>"
            for letter, answer in answers.items()
        )
        questions = "".join(
            f"<fieldset><legend>{text}</legend>"
            + "".join(
                f'<label><input type="radio" name="{name}-{position}" '
                f'data-question="{name}" value="{value}"> {choice}</label>'
                for value, choice in cls.CHOICES.items()
            )
            + "</fieldset>"
            for name, text in cls.QUESTIONS.items()
        )
        return (
            f'<section data-case="{position}"><h2>Situación {position}</h2>'
            f"<blockquote>{escape(description)}</blockquote>{shown}{questions}"
            f'<label for="notes-{position}">¿Algo que quieras comentar? (opcional)</label>'
            f'<textarea id="notes-{position}" rows="2"></textarea></section>'
        )


class Item(NamedTuple):
    """One answer to judge; only the case and the answer reach the judge."""

    case_id: str
    architecture: str
    control: str
    case: str
    answer: str


class JudgeSet:
    """Every answer once, plus controls whose result is known beforehand."""

    REVIEW: ClassVar[Path] = Corpus.ROOT.parent / "evals" / "review"
    CONTROLS_PER_RIGHT: ClassVar[int] = 1
    NONE: ClassVar[str] = "none"
    SAME: ClassVar[str] = "same"
    """The item again: how much a judge agrees with itself."""
    REPEATED: ClassVar[str] = "repeated"
    """The explanation twice: longer, and no better."""
    SWAPPED: ClassVar[str] = "swapped"
    """The answer to a case of another right: it must lose relevance."""

    @classmethod
    def items(cls, material: Material) -> list[Item]:
        items = [
            Item(
                case,
                name,
                cls.NONE,
                material.cases[case].description,
                material.answer(case, name).text,
            )
            for case in material.records
            for name in material.ARCHITECTURES
        ]
        items += cls._controls(material)
        material.chance("items").shuffle(items)
        return items

    @classmethod
    def _controls(cls, material: Material) -> list[Item]:
        """Each kind of control for the sampled cases, with both compared architectures."""
        cases = material.sample(cls.CONTROLS_PER_RIGHT)
        others = [*cases[1:], cases[0]]
        controls: list[Item] = []
        for case, other in zip(cases, others, strict=True):
            description = material.cases[case].description
            for name in (CLASSIFIER, RAG):
                answer = material.answer(case, name)
                twice = answer._replace(explanation=f"{answer.explanation} {answer.explanation}")
                swapped = material.answer(other, name)
                controls += [
                    Item(case, name, control, description, shown.text)
                    for control, shown in (
                        (cls.SAME, answer),
                        (cls.REPEATED, twice),
                        (cls.SWAPPED, swapped),
                    )
                ]
        return controls

    @classmethod
    def system(cls, corpus: Iterable[Chunk]) -> str:
        """The same instructions, rubric and official texts for both judges and every answer."""
        evidence = "\n\n".join(
            f'<text id="{c.chunk_id}" article="{c.article}">\n{c.text}\n</text>'
            for c in corpus
            if c.source != GUIDE
        )
        prompt, rubric = (
            (cls.REVIEW / name).read_text(encoding="utf-8") for name in ("prompt.md", "rubric.md")
        )
        return prompt.replace("{rubric}", rubric.partition("\n\n")[2].strip()).replace(
            "{evidence}", evidence
        )


class Regressions:
    """The cases that the reference solves in most runs and a finalist does not."""

    @classmethod
    def markdown(cls, records: list[Record], cases: Iterable[Case]) -> str:
        lines = ["# Regresiones frente al RAG", "", "No es una revisión a ciegas."]
        lost: dict[str, list[str]] = defaultdict(list)
        for finalist in (CLASSIFIER, FIXED_SHORT):
            for case_id in Comparison.of(records, RAG, finalist).only_first:
                lost[case_id].append(finalist)
        by_id = {c.id: c for c in cases}
        for case_id, finalists in lost.items():
            case = by_id[case_id]
            lines += [
                "",
                f"## {case_id}",
                "",
                f"> {case.description}",
                "",
                f"- Se esperaba: {case.expected_right or case.expected_kind}",
                f"- Falla: {', '.join(finalists)}",
            ]
            for name in (*finalists, RAG):
                lines += cls._runs(
                    [r for r in records if r.case_id == case_id and r.architecture == name]
                )
            lines += [
                "",
                "- ¿Qué le pasaría a la persona con la respuesta equivocada?",
                "- ¿Perdería un derecho o usaría mal otro? (sí / no / no lo sé)",
                "- ¿Qué habría que cambiar?",
            ]
        return "\n".join(lines)

    @staticmethod
    def _runs(records: list[Record]) -> list[str]:
        lines = ["", f"### {records[0].architecture}", ""]
        for r in sorted(records, key=lambda r: r.run_id):
            offered = f"; ofrece {', '.join(r.options)}" if r.options else ""
            mark = "correcta" if r.correct else "incorrecta"
            lines.append(f"- Corrida {r.run_id + 1}, {mark}: {r.label}{offered}")
            for field in ("explanation", "suggested_request"):
                if text := r.answer.get(field):
                    lines.append(f"  - {text}")
        return lines


@dataclass(frozen=True)
class Package:
    """The files to share, apart from the keys that would break the blinding."""

    ID: ClassVar[str] = "item-{:03d}"

    out: Path

    def write(self, material: Material, forms: int, regressions: str) -> None:
        people, judges, keys = (self.out / name for name in ("people", "judges", "keys"))
        for folder in (people, judges, keys):
            folder.mkdir(parents=True)
        made = [Form.of(material, number) for number in range(1, forms + 1)]
        for form in made:
            self._save(people / f"formulario-{form.number}.html", form.page(material))
        self._table(
            keys / "forms.csv",
            ("form", "situation", "case_id", "A", "B"),
            [
                (form.number, position, *row)
                for form in made
                for position, row in enumerate(form.order, start=1)
            ],
        )
        items = {self.ID.format(n): i for n, i in enumerate(JudgeSet.items(material), start=1)}
        lines = [
            json.dumps({"id": i, "case": item.case, "answer": item.answer}, ensure_ascii=False)
            for i, item in items.items()
        ]
        self._save(judges / "items.jsonl", "\n".join(lines) + "\n")
        self._save(judges / "system.md", JudgeSet.system(Corpus().chunks()))
        schema = json.dumps(Judgment.model_json_schema(), indent=2, ensure_ascii=False)
        self._save(judges / "judgment.schema.json", schema + "\n")
        self._table(
            keys / "items.csv",
            ("id", "case_id", "architecture", "control", "answer_words"),
            [
                (i, item.case_id, item.architecture, item.control, len(item.answer.split()))
                for i, item in items.items()
            ],
        )
        self._save(self.out / "regresiones.md", regressions + "\n")

    @staticmethod
    def _save(path: Path, text: str) -> None:
        path.write_text(text, encoding="utf-8")

    @staticmethod
    def _table(path: Path, header: tuple[str, ...], rows: list[tuple[object, ...]]) -> None:
        with path.open("w", encoding="utf-8", newline="") as file:
            csv.writer(file).writerows([header, *rows])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("records", type=Path, help="JSONL of the validation")
    parser.add_argument("--cases", type=Path, nargs="+", required=True)
    parser.add_argument("--development", type=Path, required=True, help="JSONL with regressions")
    parser.add_argument("--runs", type=int, required=True, help="runs of the validation")
    parser.add_argument("--seed", type=int, required=True)
    parser.add_argument("--forms", type=int, required=True, help="one per person")
    parser.add_argument("--out", type=Path, required=True, help="a folder that does not exist")
    args = parser.parse_args()
    if args.out.exists():
        sys.exit(f"{args.out} already exists: evaluations may have started with it")
    records = Record.load([args.records])
    plan = Plan(args.cases, list(Material.ARCHITECTURES), args.runs)
    if problems := plan.problems(records):
        sys.exit("\n".join(["the records do not match the plan:", *problems]))
    cases = [case for path in args.cases for case in Case.load(path)]
    material = Material.of(records, cases, Site.load(), args.seed)
    regressions = Regressions.markdown(Record.load([args.development]), Case.load())
    Package(args.out).write(material, args.forms, regressions)


if __name__ == "__main__":
    main()
