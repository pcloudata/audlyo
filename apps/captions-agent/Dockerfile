# LiveKit Cloud agent image for Audlyo live captions.
# Built/deployed via: lk agent create  (from this directory)
FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY agent.py .

# LiveKit Cloud injects LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET.
ENV LIVEKIT_CAPTIONS_AGENT_NAME=audlyo-captions
ENV LIVEKIT_CAPTIONS_STT_MODEL=deepgram/nova-3
ENV LIVEKIT_CAPTIONS_STT_LANGUAGE=en

CMD ["python", "agent.py", "start"]
