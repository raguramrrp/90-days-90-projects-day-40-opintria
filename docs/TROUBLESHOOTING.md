# Troubleshooting

- **Backend fails to start (`alembic` or `uvicorn` missing)**: Run `setup.bat` to create `.venv` and install dependencies.
- **Frontend shows 404 on `/dashboard`**: Ensure `frontend/dist` is built (`cd frontend && npm run build`) before launching `run.bat`.
- **`email-validator` ImportError**: Re-run `.\.venv\Scripts\pip.exe install -r backend\requirements.txt`.
- **Marketplace connector shows `requires credentials`**: Add the corresponding API keys in `.env` and restart the server.
