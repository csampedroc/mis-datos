from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration; secrets come only from environment variables."""

    model_config = SettingsConfigDict(env_prefix="MISDATOS_")

    database_url: str = "postgresql://misdatos@localhost:5432/misdatos"
    embedding_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
