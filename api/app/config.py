from typing import ClassVar, Literal, get_args

from pydantic import PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

Architecture = Literal[
    "rag", "rag-without-rewrite", "fixed", "fixed-short", "classifier", "classifier-v2"
]
RAG, RAG_WITHOUT_REWRITE, FIXED, FIXED_SHORT, CLASSIFIER, CLASSIFIER_V2 = get_args(Architecture)


class Settings(BaseSettings):
    """Runtime configuration; secrets come only from environment variables."""

    model_config = SettingsConfigDict(env_prefix="MISDATOS_")
    GEMMA_4: ClassVar[str] = "@cf/google/gemma-4-26b-a4b-it"
    MODEL_NEURON_PRICES: ClassVar[dict[str, tuple[float, float]]] = {GEMMA_4: (9091, 27273)}

    database_url: str = "postgresql://misdatos@localhost:5432/misdatos"
    architecture: Architecture = RAG
    embedding_model: str = "intfloat/multilingual-e5-large"
    min_similarity: float = 0.77
    site_origin: str = "https://misdatos.ec"
    preview_origin_pattern: str = r"https://[a-z0-9-]+-misdatos\.misdatosec\.workers\.dev"
    daily_neuron_budget: int = 9000
    neurons_per_m_input: float = 31876
    neurons_per_m_output: float = 50488
    cloudflare_account_id: str | None = None
    cloudflare_api_token: SecretStr | None = None
    llm_model: str = "@cf/mistralai/mistral-small-3.1-24b-instruct"
    llm_timeout_seconds: float = 8.0
    max_concurrent_triage: PositiveInt = 4

    @property
    def searches(self) -> bool:
        """Whether the architecture needs the database and the embedding model."""
        return self.architecture in (RAG, RAG_WITHOUT_REWRITE)

    def neuron_prices(self) -> tuple[float, float]:
        """Neurons per million input and output tokens: the model's own, else the configured."""
        return self.MODEL_NEURON_PRICES.get(
            self.llm_model, (self.neurons_per_m_input, self.neurons_per_m_output)
        )
