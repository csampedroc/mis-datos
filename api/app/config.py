from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration; secrets come only from environment variables."""

    model_config = SettingsConfigDict(env_prefix="MISDATOS_")

    database_url: str = "postgresql://misdatos@localhost:5432/misdatos"
    embedding_model: str = "intfloat/multilingual-e5-large"
    min_similarity: float = 0.77
    daily_neuron_budget: int = 9000
    neurons_per_m_input: float = 4625
    neurons_per_m_output: float = 30475
