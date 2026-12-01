(() => {
  // This script turns each native interview audio element into a custom player.
  const players = document.querySelectorAll(".interview-audio");

  players.forEach((audio) => {
    const source = audio.querySelector("source");
    if (!source || !source.src) {
      return;
    }

    // Create the player markup and place it where the native audio was.
    const player = document.createElement("div");
    player.className = "custom-audio-player";
    player.dataset.ready = "false";
    player.innerHTML = `
      <div class="waveform" role="slider" tabindex="0"
        aria-label="Seek audio" aria-valuemin="0" aria-valuemax="100"
        aria-valuenow="0" aria-disabled="true">
        <div class="playback-indicator"></div>
      </div>
      <input class="progress-slider" type="range" min="0" max="1000"
        value="0" aria-label="Playback progress" disabled>
      <div class="player-bottom-row">
        <button class="play-button" type="button"
          aria-label="Play" aria-pressed="false" disabled>
          <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 4.8v14.4c0 1 1.1 1.6 1.9 1l9.4-7.2c.7-.5.7-1.5 0-2L8.9 3.8c-.8-.6-1.9 0-1.9 1z"></path>
          </svg>
        </button>
        <div class="volume-controls">
          <svg class="speaker-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4zm11.5-1.5v9c1.8-.9 3-2.8 3-4.5s-1.2-3.6-3-4.5z"></path>
          </svg>
          <input class="volume-slider" type="range" min="0" max="100"
            value="70" aria-label="Volume">
        </div>
      </div>
    `;

    audio.insertAdjacentElement("afterend", player);

    // Remember the parts of the player that JavaScript will update.
    const waveform = player.querySelector(".waveform");
    const indicator = player.querySelector(".playback-indicator");
    const progressSlider = player.querySelector(".progress-slider");
    const playButton = player.querySelector(".play-button");
    const volumeSlider = player.querySelector(".volume-slider");
    // Start quietly with no waveform until a real audio file is decoded.
    audio.volume = 0.7;
    volumeSlider.value = "70";
    volumeSlider.style.setProperty("--progress", "70%");

    const playIcon = `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 4.8v14.4c0 1 1.1 1.6 1.9 1l9.4-7.2c.7-.5.7-1.5 0-2L8.9 3.8c-.8-.6-1.9 0-1.9 1z"></path>
      </svg>
    `;
    const pauseIcon = `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 4.5h4v15h-4zm7 0h4v15h-4z"></path>
      </svg>
    `;

    function setPlayIcon(isPlaying) {
      playButton.innerHTML = isPlaying ? pauseIcon : playIcon;
      playButton.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
      playButton.setAttribute("aria-pressed", isPlaying ? "true" : "false");
    }

    function getProgressPercent() {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
        return 0;
      }
      return Math.min(100, (audio.currentTime / audio.duration) * 100);
    }

    function updatePlayedState(percent) {
      const bars = waveform.querySelectorAll(".waveform-bar");
      bars.forEach((bar, index) => {
        const barPercent = bars.length ? ((index + 1) / bars.length) * 100 : 0;
        bar.classList.toggle("is-played", barPercent <= percent);
      });
    }

    function updateProgress() {
      const percent = getProgressPercent();
      progressSlider.value = String(Math.round(percent * 10));
      progressSlider.style.setProperty("--progress", `${percent}%`);
      indicator.style.left = `${percent}%`;
      waveform.setAttribute("aria-valuenow", String(Math.round(percent)));
      updatePlayedState(percent);
    }

    function resetPlayer() {
      audio.pause();
      audio.currentTime = 0;
      setPlayIcon(false);
      updateProgress();
    }

    async function togglePlayback() {
      if (player.dataset.ready !== "true") {
        return;
      }

      if (audio.paused) {
        try {
          await audio.play();
        } catch (error) {
          setPlayIcon(false);
        }
      } else {
        audio.pause();
      }
    }

    function seekToPercent(percent) {
      if (
        player.dataset.ready !== "true" ||
        !Number.isFinite(audio.duration)
      ) {
        return;
      }

      const safePercent = Math.max(0, Math.min(100, percent));
      audio.currentTime = (safePercent / 100) * audio.duration;
      updateProgress();
    }

    // The Web Audio API reads and decodes the real file to build bar heights.
    async function createWaveform() {
      try {
        const response = await fetch(source.src);
        if (!response.ok) {
          throw new Error("Audio file could not be found.");
        }

        const audioData = await response.arrayBuffer();
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) {
          throw new Error("Web Audio API is not supported.");
        }

        const context = new AudioContext();
        const decodedAudio = await context.decodeAudioData(audioData);
        await context.close();

        const channel = decodedAudio.getChannelData(0);
        const barCount = 96;
        const blockSize = Math.floor(channel.length / barCount);
        const heights = [];
        let tallestPeak = 0;

        for (let barIndex = 0; barIndex < barCount; barIndex += 1) {
          const start = barIndex * blockSize;
          const end = Math.min(start + blockSize, channel.length);
          let peak = 0;

          for (let sample = start; sample < end; sample += 1) {
            peak = Math.max(peak, Math.abs(channel[sample]));
          }

          heights.push(peak);
          tallestPeak = Math.max(tallestPeak, peak);
        }

        // If the file has no usable audio, do not draw misleading bars.
        if (tallestPeak === 0) {
          throw new Error("Decoded audio contains no waveform data.");
        }

        heights.forEach((peak) => {
          const bar = document.createElement("span");
          bar.className = "waveform-bar";
          const height = 12 + (peak / tallestPeak) * 48;
          bar.style.height = `${Math.round(height)}px`;
          waveform.insertBefore(bar, indicator);
        });

        player.dataset.ready = "true";
        waveform.setAttribute("aria-disabled", "false");
        progressSlider.disabled = false;
        playButton.disabled = false;
      } catch (error) {
        // A missing or unsupported file leaves the player empty and disabled.
        player.dataset.ready = "false";
        progressSlider.disabled = true;
        playButton.disabled = true;
        waveform.setAttribute("aria-disabled", "true");
      }
    }

    playButton.addEventListener("click", togglePlayback);

    progressSlider.addEventListener("input", () => {
      seekToPercent((Number(progressSlider.value) / 1000) * 100);
    });

    volumeSlider.addEventListener("input", () => {
      const volume = Number(volumeSlider.value);
      audio.volume = volume / 100;
      volumeSlider.style.setProperty("--progress", `${volume}%`);
    });

    waveform.addEventListener("click", (event) => {
      const bounds = waveform.getBoundingClientRect();
      const percent = ((event.clientX - bounds.left) / bounds.width) * 100;
      seekToPercent(percent);
    });

    waveform.addEventListener("keydown", (event) => {
      if (player.dataset.ready !== "true") {
        return;
      }

      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const direction = event.key === "ArrowRight" ? 1 : -1;
        seekToPercent(getProgressPercent() + direction * 5);
      } else if (event.key === "Home") {
        event.preventDefault();
        seekToPercent(0);
      } else if (event.key === "End") {
        event.preventDefault();
        seekToPercent(100);
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        togglePlayback();
      }
    });

    audio.addEventListener("play", () => setPlayIcon(true));
    audio.addEventListener("pause", () => {
      if (!audio.ended) {
        setPlayIcon(false);
      }
    });
    audio.addEventListener("ended", resetPlayer);
    audio.addEventListener("timeupdate", updateProgress);
    audio.addEventListener("loadedmetadata", updateProgress);
    audio.addEventListener("error", () => {
      player.dataset.ready = "false";
      progressSlider.disabled = true;
      playButton.disabled = true;
      waveform.setAttribute("aria-disabled", "true");
    });

    createWaveform();
  });
})();
