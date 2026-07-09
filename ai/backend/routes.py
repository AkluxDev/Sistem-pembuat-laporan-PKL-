# backend/ai/routes.py
from flask import Blueprint, request, jsonify, Response
from flask_login import current_user
from .controller import ai_agent_controller
from .service import ai_agent_service
from .exceptions import AIError
import logging

logger = logging.getLogger(__name__)

ai_blueprint = Blueprint("ai_agent_backend", __name__, url_prefix="/api/ai")

@ai_blueprint.route("/chat", methods=["POST"])
def chat_endpoint():
    """Exposes standard blocking chat processing."""
    # Ambil user_id dari Flask-Login jika tersedia
    if current_user and current_user.is_authenticated:
        user_id = str(current_user.id)
    else:
        user_id = "siswa_demo_user"

    try:
        payload = request.get_json() or {}

        # Layer kompatibilitas: jika data dikirim dari ai_agent-sidebar.js secara flat, masukkan ke context
        if "context" not in payload:
            payload["context"] = {
                "active_chapter": payload.get("activeChapter", "bab1"),
                "editor_text": payload.get("editorText", "")
            }

        result, status_code = ai_agent_controller.handle_chat_message(user_id, payload)
        return jsonify(result), status_code

    except AIError as ae:
        logger.error(f"[AI Route] AIError: {ae.message}")
        return jsonify({"success": False, "error": {"message": ae.message, "status_code": ae.status_code}}), ae.status_code
    except Exception as e:
        logger.exception(f"[AI Route] Unexpected error in chat_endpoint: {e}")
        return jsonify({"success": False, "error": {"message": "Terjadi kesalahan internal. Silakan coba kembali.", "status_code": 500}}), 500


@ai_blueprint.route("/chat/stream", methods=["POST"])
def chat_stream_endpoint():
    """Exposes real-time SSE chunks streaming."""
    if current_user and current_user.is_authenticated:
        user_id = str(current_user.id)
    else:
        user_id = "siswa_demo_user"

    try:
        payload = request.get_json() or {}
        prompt = payload.get("prompt", "")

        if "context" not in payload:
            context = {
                "active_chapter": payload.get("activeChapter", "bab1"),
                "editor_text": payload.get("editorText", "")
            }
        else:
            context = payload.get("context", {})

        def event_generator():
            try:
                for chunk in ai_agent_service.process_chat_stream(user_id, prompt, context):
                    yield chunk
            except Exception as e:
                import json
                error_payload = json.dumps({"message": str(e), "done": True})
                yield f"event: error\ndata: {error_payload}\n\n"

        return Response(event_generator(), mimetype="text/event-stream")

    except Exception as e:
        logger.exception(f"[AI Route] Unexpected error in chat_stream_endpoint: {e}")
        return jsonify({"success": False, "error": {"message": "Terjadi kesalahan internal pada streaming.", "status_code": 500}}), 500
