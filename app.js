/* ==========================================================================
   로또 (Lotto) 럭키 드로우 - Application Logic
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

  // --- State Variables ---
  const selectedNumbers = new Set();
  let currentResult = null;
  let savedTickets = JSON.parse(localStorage.getItem('lotto_saved_tickets') || '[]');
  let isDrawing = false;
  let isSoundEnabled = true;

  // --- DOM Elements ---
  const numberGrid = document.getElementById('numberGrid');
  const selectCountBadge = document.getElementById('selectCount');
  const clearBtn = document.getElementById('clearBtn');
  const drawBtn = document.getElementById('drawBtn');
  const saveBtn = document.getElementById('saveBtn');
  const soundToggle = document.getElementById('soundToggle');
  const resultBallsContainer = document.getElementById('resultBalls');
  const winRankDisplay = document.getElementById('winRankDisplay');
  const ticketsListContainer = document.getElementById('ticketsList');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const toastEl = document.getElementById('toast');

  // ==========================================================================
  // 1. Web Audio API Sound Synthesizer
  // ==========================================================================
  let audioCtx = null;

  function initAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  soundToggle.addEventListener('change', (e) => {
    isSoundEnabled = e.target.checked;
    if (isSoundEnabled) initAudio();
  });

  function playPopSound(freq = 600) {
    if (!isSoundEnabled) return;
    initAudio();
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.8, audioCtx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + 0.08);
    } catch (e) {}
  }

  function playWinChime() {
    if (!isSoundEnabled) return;
    initAudio();
    try {
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        setTimeout(() => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

          gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);

          osc.connect(gain);
          gain.connect(audioCtx.destination);

          osc.start();
          osc.stop(audioCtx.currentTime + 0.35);
        }, idx * 100);
      });
    } catch (e) {}
  }

  // ==========================================================================
  // 2. Lotto Ball Utilities
  // ==========================================================================
  function getBallColorClass(num) {
    if (num <= 10) return 'yellow';
    if (num <= 20) return 'blue';
    if (num <= 30) return 'red';
    if (num <= 40) return 'purple';
    return 'green';
  }

  function getBallHexColor(num) {
    if (num <= 10) return '#ffd32a';
    if (num <= 20) return '#4bcffa';
    if (num <= 30) return '#ff5e57';
    if (num <= 40) return '#808e9b';
    return '#0be881';
  }

  function createBallDOM(num, isBonus = false) {
    const ball = document.createElement('div');
    ball.className = `lotto-ball ${getBallColorClass(num)} ${isBonus ? 'bonus-ball' : ''}`;
    ball.textContent = num;
    return ball;
  }

  // ==========================================================================
  // 3. Interactive Manual Number Selection Board (1~45 Grid)
  // ==========================================================================
  function initNumberGrid() {
    numberGrid.innerHTML = '';
    for (let i = 1; i <= 45; i++) {
      const numBtn = document.createElement('div');
      numBtn.className = `grid-num ${getBallColorClass(i)}`;
      numBtn.textContent = i;
      numBtn.dataset.num = i;

      numBtn.addEventListener('click', () => toggleNumber(i, numBtn));
      numberGrid.appendChild(numBtn);
    }
  }

  function toggleNumber(num, el) {
    if (isDrawing) return;
    initAudio();

    if (selectedNumbers.has(num)) {
      selectedNumbers.delete(num);
      el.classList.remove('selected');
      playPopSound(400);
    } else {
      if (selectedNumbers.size >= 6) {
        showToast('로또 번호는 6개까지만 선택 가능합니다!');
        return;
      }
      selectedNumbers.add(num);
      el.classList.add('selected');
      playPopSound(500 + num * 10);
    }
    updateGridUI();
  }

  function updateGridUI() {
    selectCountBadge.textContent = `${selectedNumbers.size} / 6 선택됨`;
    
    const allGridBtns = numberGrid.querySelectorAll('.grid-num');
    allGridBtns.forEach(btn => {
      const n = parseInt(btn.dataset.num);
      if (selectedNumbers.has(n)) {
        btn.classList.add('selected');
      } else {
        btn.classList.remove('selected');
      }
    });
  }

  clearBtn.addEventListener('click', () => {
    if (isDrawing) return;
    if (selectedNumbers.size === 0) return;
    selectedNumbers.clear();
    updateGridUI();
    playPopSound(350);
  });

  // ==========================================================================
  // 4. Bouncing Lottery Machine Physics (Canvas 2D Engine)
  // ==========================================================================
  const canvas = document.getElementById('machineCanvas');
  const ctx = canvas.getContext('2d');
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  const drumRadius = canvas.width / 2 - 8;

  const machineBalls = [];
  const TOTAL_MACHINE_BALLS = 28;

  function initMachinePhysics() {
    machineBalls.length = 0;
    for (let i = 0; i < TOTAL_MACHINE_BALLS; i++) {
      const num = (i % 45) + 1;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * (drumRadius - 25);
      machineBalls.push({
        num: num,
        x: centerX + Math.cos(angle) * r,
        y: centerY + Math.sin(angle) * r,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        radius: 11,
        color: getBallHexColor(num)
      });
    }
  }

  let isBlowerActive = false;

  function animateMachine() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const bgGradient = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, drumRadius);
    bgGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
    bgGradient.addColorStop(1, 'rgba(215, 230, 255, 0.2)');
    ctx.fillStyle = bgGradient;
    ctx.beginPath();
    ctx.arc(centerX, centerY, drumRadius, 0, Math.PI * 2);
    ctx.fill();

    machineBalls.forEach(ball => {
      if (isBlowerActive) {
        ball.vy -= 0.3 + Math.random() * 0.4;
        ball.vx += (Math.random() - 0.5) * 1.2;
      } else {
        ball.vy += 0.12;
      }

      ball.x += ball.vx;
      ball.y += ball.vy;

      ball.vx *= 0.99;
      ball.vy *= 0.99;

      const dx = ball.x - centerX;
      const dy = ball.y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxDist = drumRadius - ball.radius;

      if (dist > maxDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = centerX + nx * maxDist;
        ball.y = centerY + ny * maxDist;

        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.85;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.85;

        if (isBlowerActive && Math.random() < 0.05) {
          playPopSound(300 + Math.random() * 400);
        }
      }

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.15)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;

      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fillStyle = ball.color;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ball.x - 3, ball.y - 3, ball.radius * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fill();

      ctx.restore();
    });

    requestAnimationFrame(animateMachine);
  }

  // ==========================================================================
  // 5. Official Lotto Drawing & Winning Evaluation Logic
  // ==========================================================================
  drawBtn.addEventListener('click', startLottoDraw);

  function startLottoDraw() {
    if (isDrawing) return;

    // Check if user selected exactly 6 numbers
    if (selectedNumbers.size !== 6) {
      showToast('⚠️ 로또 번호 6개를 모두 선택한 후 추첨해주세요!');
      return;
    }

    initAudio();

    const userSelected = Array.from(selectedNumbers).sort((a, b) => a - b);

    // 1. Generate 6 REAL RANDOM winning numbers from 1~45
    const pool = Array.from({ length: 45 }, (_, i) => i + 1);
    const winningNumbers = [];
    for (let i = 0; i < 6; i++) {
      const randIdx = Math.floor(Math.random() * pool.length);
      winningNumbers.push(pool.splice(randIdx, 1)[0]);
    }
    winningNumbers.sort((a, b) => a - b);

    // 2. Generate 1 Bonus number from remaining 39 numbers
    const bonusNumber = pool[Math.floor(Math.random() * pool.length)];

    // 3. Evaluate Match & Rank
    const matchedNumbers = userSelected.filter(n => winningNumbers.includes(n));
    const matchCount = matchedNumbers.length;
    const hasBonusMatch = userSelected.includes(bonusNumber);

    let rankTitle = '';
    let rankClass = '';
    let prizeDetail = '';

    if (matchCount === 6) {
      rankTitle = '🥇 1등 당첨!';
      rankClass = 'rank-1';
      prizeDetail = '축하합니다! 6개 번호가 모두 일치합니다!';
    } else if (matchCount === 5 && hasBonusMatch) {
      rankTitle = '🥈 2등 당첨!';
      rankClass = 'rank-2';
      prizeDetail = '대박! 5개 일치 + 보너스 번호 일치!';
    } else if (matchCount === 5) {
      rankTitle = '🥉 3등 당첨!';
      rankClass = 'rank-3';
      prizeDetail = '축하합니다! 5개 번호 일치!';
    } else if (matchCount === 4) {
      rankTitle = '🎖️ 4등 당첨 (5만원)';
      rankClass = 'rank-4';
      prizeDetail = `4개 번호 일치 (${matchedNumbers.join(', ')})`;
    } else if (matchCount === 3) {
      rankTitle = '🎖️ 5등 당첨 (5천원)';
      rankClass = 'rank-5';
      prizeDetail = `3개 번호 일치 (${matchedNumbers.join(', ')})`;
    } else {
      rankTitle = '❌ 꽝 (낙첨)';
      rankClass = 'rank-lose';
      prizeDetail = matchCount > 0 
        ? `${matchCount}개 번호 일치 (${matchedNumbers.join(', ')}) - 다음 기회에!`
        : '일치하는 번호가 없습니다 (다음 기회에!)';
    }

    currentResult = {
      userNumbers: userSelected,
      winningNumbers: winningNumbers,
      bonus: bonusNumber,
      matchedNumbers: matchedNumbers,
      matchCount: matchCount,
      hasBonusMatch: hasBonusMatch,
      rankTitle: rankTitle,
      rankClass: rankClass,
      prizeDetail: prizeDetail,
      date: getFormattedDate()
    };

    // UI State: Disable controls during drawing
    isDrawing = true;
    drawBtn.disabled = true;
    saveBtn.disabled = true;
    isBlowerActive = true;

    // Hide previous rank display & clear slot
    winRankDisplay.style.display = 'none';
    winRankDisplay.innerHTML = '';
    resultBallsContainer.innerHTML = '';

    // Step-by-step ball drop animation
    const drawSequence = [...winningNumbers, bonusNumber];

    drawSequence.forEach((num, index) => {
      setTimeout(() => {
        if (index === 6) {
          const plusSpan = document.createElement('span');
          plusSpan.className = 'plus-sign';
          plusSpan.textContent = '+';
          resultBallsContainer.appendChild(plusSpan);
        }

        const isBonus = (index === 6);
        const ballDOM = createBallDOM(num, isBonus);
        resultBallsContainer.appendChild(ballDOM);

        playPopSound(isBonus ? 900 : 450 + num * 8);

        // Sequence Finished: Display Result Evaluation
        if (index === drawSequence.length - 1) {
          setTimeout(() => {
            isBlowerActive = false;
            isDrawing = false;
            drawBtn.disabled = false;
            saveBtn.disabled = false;

            // Render Result Box
            winRankDisplay.innerHTML = `
              <div class="win-rank-box">
                <div class="rank-badge ${rankClass}">${rankTitle}</div>
                <div class="match-details">${prizeDetail}</div>
                <div style="font-size: 0.8rem; color: #747d8c; margin-top: 2px;">
                  내 선택 번호: [ ${userSelected.join(', ')} ]
                </div>
              </div>
            `;
            winRankDisplay.style.display = 'block';

            if (matchCount >= 3) {
              playWinChime();
              if (matchCount >= 5) triggerConfetti();
              showToast(`🎉 ${rankTitle} 결과를 확인해보세요!`);
            } else {
              showToast(`아쉽네요! ${rankTitle}`);
            }

          }, 350);
        }
      }, (index + 1) * 450);
    });
  }

  // ==========================================================================
  // 6. Saved Tickets Management (LocalStorage)
  // ==========================================================================
  saveBtn.addEventListener('click', () => {
    if (!currentResult) return;
    initAudio();

    const exists = savedTickets.some(t => 
      t.userNumbers.join(',') === currentResult.userNumbers.join(',') && 
      t.winningNumbers.join(',') === currentResult.winningNumbers.join(',')
    );

    if (exists) {
      showToast('이미 저장된 이번 회차 결과입니다.');
      return;
    }

    savedTickets.unshift({
      id: Date.now(),
      ...currentResult
    });

    saveTicketsToStorage();
    renderSavedTickets();
    playPopSound(800);
    showToast('💾 내 번호 및 당첨 결과가 목록에 저장되었습니다!');
  });

  clearHistoryBtn.addEventListener('click', () => {
    if (savedTickets.length === 0) return;
    if (confirm('저장된 로또 번호 목록을 모두 삭제하시겠습니까?')) {
      savedTickets = [];
      saveTicketsToStorage();
      renderSavedTickets();
      showToast('전체 삭제되었습니다.');
    }
  });

  function saveTicketsToStorage() {
    localStorage.setItem('lotto_saved_tickets', JSON.stringify(savedTickets));
  }

  function renderSavedTickets() {
    if (savedTickets.length === 0) {
      ticketsListContainer.innerHTML = `
        <div class="empty-state">
          <span>🎈 아직 저장된 로또 기록이 없습니다. 번호를 직접 고르고 당첨을 확인해보세요!</span>
        </div>
      `;
      return;
    }

    ticketsListContainer.innerHTML = '';
    savedTickets.forEach(ticket => {
      const item = document.createElement('div');
      item.className = 'ticket-item';

      const meta = document.createElement('div');
      meta.className = 'ticket-meta';
      meta.innerHTML = `
        <span class="ticket-type" style="color: ${ticket.matchCount >= 3 ? '#ff4757' : '#747d8c'}">${ticket.rankTitle}</span>
        <span class="ticket-date">${ticket.date}</span>
      `;

      const ballsDiv = document.createElement('div');
      ballsDiv.className = 'ticket-balls';

      ticket.userNumbers.forEach(n => {
        const ball = createBallDOM(n);
        // Highlight if this number matched winning numbers
        if (ticket.matchedNumbers && ticket.matchedNumbers.includes(n)) {
          ball.style.transform = 'scale(1.1)';
          ball.style.outline = '2.5px solid #ff4757';
        }
        ballsDiv.appendChild(ball);
      });

      const actions = document.createElement('div');
      actions.className = 'ticket-actions';

      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn-icon';
      copyBtn.title = '번호 복사';
      copyBtn.innerHTML = '📋';
      copyBtn.addEventListener('click', () => copyTicketText(ticket));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-icon';
      delBtn.title = '삭제';
      delBtn.innerHTML = '🗑️';
      delBtn.addEventListener('click', () => deleteTicket(ticket.id));

      actions.appendChild(copyBtn);
      actions.appendChild(delBtn);

      item.appendChild(meta);
      item.appendChild(ballsDiv);
      item.appendChild(actions);

      ticketsListContainer.appendChild(item);
    });
  }

  function deleteTicket(id) {
    savedTickets = savedTickets.filter(t => t.id !== id);
    saveTicketsToStorage();
    renderSavedTickets();
    showToast('선택한 티켓이 삭제되었습니다.');
  }

  function copyTicketText(ticket) {
    const text = `[럭키팟 로또] 내 번호: ${ticket.userNumbers.join(', ')} -> 결과: ${ticket.rankTitle}`;
    navigator.clipboard.writeText(text).then(() => {
      showToast('📋 번호와 결과가 클립보드에 복사되었습니다!');
    }).catch(() => {
      showToast('복사에 실패했습니다.');
    });
  }

  function getFormattedDate() {
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${m}.${d} ${hh}:${mm}`;
  }

  // ==========================================================================
  // 7. Helpers: Toast & Confetti
  // ==========================================================================
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2500);
  }

  const confettiCanvas = document.getElementById('confettiCanvas');
  const cCtx = confettiCanvas.getContext('2d');
  let confettiParticles = [];

  function resizeConfetti() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resizeConfetti);
  resizeConfetti();

  function triggerConfetti() {
    confettiParticles = [];
    const colors = ['#ff4757', '#ffd32a', '#4bcffa', '#0be881', '#ffc048', '#ff78ae'];
    for (let i = 0; i < 90; i++) {
      confettiParticles.push({
        x: confettiCanvas.width / 2,
        y: confettiCanvas.height / 2,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.7) * 18,
        size: Math.random() * 8 + 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rSpeed: (Math.random() - 0.5) * 10,
        opacity: 1
      });
    }
    requestAnimationFrame(renderConfetti);
  }

  function renderConfetti() {
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    let active = false;

    confettiParticles.forEach(p => {
      if (p.opacity <= 0) return;
      active = true;

      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35;
      p.rotation += p.rSpeed;
      p.opacity -= 0.012;

      cCtx.save();
      cCtx.globalAlpha = Math.max(0, p.opacity);
      cCtx.translate(p.x, p.y);
      cCtx.rotate((p.rotation * Math.PI) / 180);
      cCtx.fillStyle = p.color;
      cCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      cCtx.restore();
    });

    if (active) {
      requestAnimationFrame(renderConfetti);
    } else {
      cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // ==========================================================================
  // Initialization
  // ==========================================================================
  initNumberGrid();
  initMachinePhysics();
  animateMachine();
  renderSavedTickets();

});
