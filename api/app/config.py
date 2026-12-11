from pydantic import PositiveInt, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration; secrets come only from environment variables."""

    model_config = SettingsConfigDict(env_prefix="MISDATOS_")

    database_url: str = "postgresql://misdatos@localhost:5432/misdatos"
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
