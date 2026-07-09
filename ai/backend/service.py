# backend/ai/service.py
import time
from typing import Dict, Any, Iterator
from .config import AIConfig
from .exceptions import AIError
from .rate_limit import rate_limiter
from .permissions import permission_guard
from .sanitizer import InputSanitizer
from .validator import InputValidator
from .memory import ConversationMemory, session_memories
from .prompt_builder import PromptBuilder
from .provider import ProviderFactory
from .reasoning import ReasoningEngine
from .stream import SSEFormatter
from .metrics import metrics_collector
from .cache import prompt_cache
from .tokenizer import TokenEstimator
from .logger import ai_logger

class AIAgentService:
    def __init__(self):
        self.provider = ProviderFactory.get_provider()

    def process_chat_request(self, user_id: str, prompt: str, context: Dict[str, Any]) -> str:
        """Fully orchestrates the high-level request pipeline."""
        start_time = time.time()
        
        try:
            # 1. Validation & Rate Limiting
            InputValidator.validate_chat_request({"prompt": prompt})
            rate_limiter.is_allowed(user_id)
            permission_guard.enforce_permission(context.get("role", "student"), "chat")
            
            # 2. Safety scan for Prompt Injections
            if InputSanitizer.scan_prompt_injection(prompt):
                ai_logger.security("Prompt injection command detected!", user_id=user_id, prompt=prompt)
                raise AIError("Request rejected for security policy reasons.", status_code=400)
                
            # 3. Cache lookup
            cache_key = f"{prompt}:{context.get('active_chapter', '')}"
            cached_res = prompt_cache.get(cache_key)
            if cached_res:
                metrics_collector.record_request(0, (time.time() - start_time) * 1000, cache_hit=True)
                return cached_res

            # 4. Memory management
            if user_id not in session_memories:
                session_memories[user_id] = ConversationMemory()
            memory_block = session_memories[user_id]
            recalled_memories = memory_block.get_memories()

            # 5. Compile final prompt
            final_prompt = PromptBuilder.build_chat_prompt(prompt, context, recalled_memories)
            estimated_tokens = TokenEstimator.estimate_tokens(final_prompt)
            
            # 6. Generate CoT reasoning steps
            thinking_steps = ReasoningEngine.generate_thinking_steps(prompt)
            ai_logger.info("Executing LLM generation", user_id=user_id, tokens=estimated_tokens)

            # 7. Query Provider API
            raw_response = self.provider.generate(final_prompt, system_instruction=thinking_steps)
            
            # 8. Save output context to memory
            memory_block.add_message("user", prompt)
            memory_block.add_message("assistant", raw_response)
            
            # 9. Cache output results
            prompt_cache.set(cache_key, raw_response)
            
            # 10. Audit trace and recording
            latency = (time.time() - start_time) * 1000
            metrics_collector.record_request(estimated_tokens, latency, cache_hit=False)
            ai_logger.audit("chat_response", user_id, success=True, latency_ms=latency)
            
            return raw_response
            
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            metrics_collector.record_request(0, latency, error=True)
            ai_logger.error(f"Error processing chat request: {str(e)}", user_id=user_id)
            raise e

    def process_chat_stream(self, user_id: str, prompt: str, context: Dict[str, Any]) -> Iterator[str]:
        """Streams formatting chunks using SSE patterns."""
        try:
            InputValidator.validate_chat_request({"prompt": prompt})
            rate_limiter.is_allowed(user_id)
            
            if user_id not in session_memories:
                session_memories[user_id] = ConversationMemory()
            memory_block = session_memories[user_id]
            recalled_memories = memory_block.get_memories()
            
            final_prompt = PromptBuilder.build_chat_prompt(prompt, context, recalled_memories)
            thinking_steps = ReasoningEngine.generate_thinking_steps(prompt)
            
            stream_iter = self.provider.generate_stream(final_prompt, system_instruction=thinking_steps)
            
            full_response = []
            for chunk in stream_iter:
                full_response.append(chunk)
                yield SSEFormatter.text_chunk(chunk, thinking_steps)
                
            # Add dialogue back to memory upon completion of the full stream
            complete_text = "".join(full_response)
            memory_block.add_message("user", prompt)
            memory_block.add_message("assistant", complete_text)
            
            yield SSEFormatter.done_chunk()
            
        except Exception as e:
            yield SSEFormatter.format_chunk("error", {"message": str(e)})

ai_agent_service = AIAgentService()
