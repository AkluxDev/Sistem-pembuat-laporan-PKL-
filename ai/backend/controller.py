# backend/ai/controller.py
from typing import Dict, Any, Tuple
from .service import ai_agent_service
from .exceptions import AIError
from .logger import ai_logger

class AIAgentController:
    @staticmethod
    def handle_chat_message(user_id: str, payload: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
        """Binds incoming route variables to service processors."""
        prompt = payload.get("prompt", "")
        context = payload.get("context", {})
        
        try:
            response_text = ai_agent_service.process_chat_request(user_id, prompt, context)
            
            return {
                "success": True,
                "data": {
                    "response": response_text,
                    "thinking_steps": "Evaluasi parameter berhasil dijalankan oleh Nara."
                }
            }, 200
            
        except AIError as ae:
            return {
                "success": False,
                "error": {
                    "message": ae.message,
                    "status_code": ae.status_code
                }
            }, ae.status_code
            
        except Exception as e:
            ai_logger.error(f"Internal Controller failure: {str(e)}", user_id=user_id)
            return {
                "success": False,
                "error": {
                    "message": "Terjadi kesalahan internal pada sistem Nara. Silakan coba kembali.",
                    "status_code": 500
                }
            }, 500

ai_agent_controller = AIAgentController()
