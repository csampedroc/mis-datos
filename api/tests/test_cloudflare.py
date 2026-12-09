import json
from http import HTTPStatus
from typing import Any

import httpx
import pytest

from app.config import Settings
from app.llm.base import MalformedReply, Usage
from app.llm.cloudflare import CloudflareWorkersAIProvider, configured_provider
from app.rag.schema import TriageResult

ACCOUNT = "account-id"
BEARER = "fixture-bearer"
MODEL = "@cf/vendor/model"
TIMEOUT_SECONDS = 8.0
ANSWER = {"kind": "unclear", "explanation": "¿Qué pasó?", "citations": []}
PROMPT_TOKENS = 1200
COMPLETION_TOKENS = 150
NEURONS = 12.5
USAGE = {"prompt_tokens": PROMPT_TOKENS, "completion_tokens": COMPLETION_TOKENS, "neurons": NEURONS}


def provider(result: dict[str, Any], seen: list[httpx.Request]) -> CloudflareWorkersAIProvider:
    def reply(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(HTTPStatus.OK, json={"success": True, "result": result})

    client = httpx.Client(transport=httpx.MockTransport(reply))
    return CloudflareWorkersAIProvider(ACCOUNT, BEARER, MODEL, TIMEOUT_SECONDS, client=client)


@pytest.mark.parametrize(
    "result",
    [
        {"response": ANSWER, "usage": USAGE},
        {"response": json.dumps(ANSWER), "usage": USAGE},
        {"choices": [{"message": {"content": json.dumps(ANSWER)}}], "usage": USAGE},
    ],
    ids=["json-mode-object", "json-mode-string", "chat-completion"],
)
def test_the_reply_is_parsed_with_its_token_usage(result: dict[str, Any]) -> None:
    seen: list[httpx.Request] = []

    data, usage = provider(result, seen).generate_structured("system", "user", TriageResult)

    assert (data, usage) == (ANSWER, Usage(PROMPT_TOKENS, COMPLETION_TOKENS, NEURONS))
    sent = json.loads(seen[0].content)
    assert seen[0].url.path.endswith(f"/accounts/{ACCOUNT}/ai/run/{MODEL}")
    assert seen[0].headers["Authorization"] == f"Bearer {BEARER}"
    assert [m["content"] for m in sent["messages"]] == ["system", "user"]
    assert sent["response_format"]["json_schema"] == TriageResult.model_json_schema()


@pytest.mark.parametrize("content", ["Claro, aquí va:", "[1, 2]"], ids=["prose", "json-list"])
def test_a_reply_that_is_not_a_json_object_raises_with_what_it_cost(content: str) -> None:
    with pytest.raises(MalformedReply) as raised:
        provider({"response": content, "usage": USAGE}, []).generate_structured(
            "system", "user", TriageResult
        )

    assert raised.value.usage == Usage(PROMPT_TOKENS, COMPLETION_TOKENS, NEURONS)


@pytest.mark.parametrize(
    ("missing", "configured"),
    [
        (None, True),
        ("cloudflare_account_id", False),
        ("cloudflare_api_token", False),
        ("llm_model", True),
    ],
    ids=["configured", "no-account", "no-token", "default-model"],
)
def test_the_provider_exists_only_when_fully_configured(
    missing: str | None, configured: bool
) -> None:
    values: dict[str, Any] = {
        "cloudflare_account_id": ACCOUNT,
        "cloudflare_api_token": BEARER,
        "llm_model": MODEL,
    }
    present = {k: v for k, v in values.items() if k != missing}
    settings = Settings(**present)

    assert isinstance(configured_provider(settings), CloudflareWorkersAIProvider) is configured
