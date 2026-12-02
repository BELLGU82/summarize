/* משתנים גלובליים */
let transcriptionResult;
let apiKey = "";
let summarizationApiKey = "";
let audioBlob;
let mediaRecorder;
let recordedChunks = [];
let isRecording = false;
let isPaused = false;
let audioSource = null;
let selectedFile = null;
let uploadedTextContent = "";
let accumulatedDuration = 0;
let finalTranscription = "";
let recordTimer;
let recordSeconds = 0;
let recordStream;
let audioContext;
let audioAnalyser;
let visualizationInterval;
let isDarkMode = false;
let retryCount = 0;
let maxRetries = 3;

document.addEventListener('DOMContentLoaded', () => {
  // שימוש בהגדרות שמורות
  loadStoredSettings();
  setupButtons();
  // יצירת פסי ויזואליזציה להקלטה
  createVisualizationBars(50); // מספר הפסים
  // הגדרת כפתור החלפת תצוגה (כהה/בהיר)
  document.querySelector('.theme-toggle').addEventListener('click', toggleDarkMode);
  // הוספת אירועים להצגת/הסתרת מפתחות API
  document.getElementById('showHideApiKey').addEventListener('click', () => togglePasswordVisibility('apiKeyInput', 'showHideApiKey'));
  document.getElementById('showHideSummKey').addEventListener('click', () => togglePasswordVisibility('summarizationApiKeyInput', 'showHideSummKey'));

  // הגדרת אזורי גרירה ושחרור
  setupDropZones();

  // הגדרת קיצורי מקלדת
  setupKeyboardShortcuts();
});

function setupButtons() {
  const actions = {
    'api-guide': toggleApiGuide,
    'audio-selection': toggleAudioSelection,
    refresh: refreshApp,
    'test-keys': testApiKeys,
    'use-keys': saveApiKeys,
    'audio-tab': (button) => showAudioTab(button.dataset.tab),
    record: toggleRecording,
    'pause-recording': pauseRecording,
    'play-recording': playRecording,
    'delete-recording': deleteRecording,
    'summarize-text': summarizeTextFile,
    'cancel-audio': cancelAudio,
    'confirm-audio': confirmAudioInput,
    transcribe,
    'transcription-tab': (button) => showTab(button.dataset.tab),
    'expand-transcription': toggleTranscription,
    'save-transcription': saveEditedTranscription,
    'copy-transcription': copyToClipboard,
    'download-transcription': downloadTranscription,
    'identify-speakers': identifySpeakers,
    'summarize-meeting': () => summarizeMeeting(),
    'close-summary': () => closePopup('summaryPopup'),
    'download-summary': downloadSummary,
    'email-summary': sendSummaryByEmail,
    'translate-summary': translateSummary,
  };

  document.querySelectorAll('[data-action]').forEach((button) => {
    const action = actions[button.dataset.action];
    button.addEventListener('click', () => action(button));
  });
}

/* ========== הגדרת אזורי גרירה ושחרור ========== */
function setupDropZones() {
  // קובץ אודיו
  const audioDropZone = document.getElementById('audioDropZone');
  const audioFileInput = document.getElementById('audioFile');
  audioFileInput.addEventListener('change', handleFileSelect);

  audioDropZone.addEventListener('click', () => {
    audioFileInput.click();
  });

  audioDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    audioDropZone.classList.add('drag-over');
  });

  audioDropZone.addEventListener('dragleave', () => {
    audioDropZone.classList.remove('drag-over');
  });

  audioDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    audioDropZone.classList.remove('drag-over');

    if (e.dataTransfer.files.length) {
      audioFileInput.files = e.dataTransfer.files;
      handleFileSelect({ target: audioFileInput });
    }
  });

  // קובץ טקסט
  const textDropZone = document.getElementById('textDropZone');
  const textFileInput = document.getElementById('textFile');
  textFileInput.addEventListener('change', handleTextFileSelect);

  textDropZone.addEventListener('click', () => {
    textFileInput.click();
  });

  textDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    textDropZone.classList.add('drag-over');
  });

  textDropZone.addEventListener('dragleave', () => {
    textDropZone.classList.remove('drag-over');
  });

  textDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    textDropZone.classList.remove('drag-over');

    if (e.dataTransfer.files.length) {
      textFileInput.files = e.dataTransfer.files;
      handleTextFileSelect({ target: textFileInput });
    }
  });
}

/* ========== הגדרת קיצורי מקלדת ========== */
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Alt + R = רענן
    if (e.altKey && e.key === 'r') {
      e.preventDefault();
      refreshApp();
    }

    // Alt + T = תמלל
    if (e.altKey && e.key === 't') {
      e.preventDefault();
      transcribe();
    }

    // Alt + S = סכם
    if (e.altKey && e.key === 's') {
      e.preventDefault();
      if (window.finalTranscription) {
        summarizeMeeting();
      } else {
        showMessage('⚠️ אין תמלול זמין לסיכום.', 'warning');
      }
    }

    // Alt + C = העתק
    if (e.altKey && e.key === 'c') {
      e.preventDefault();
      copyToClipboard();
    }
  });
}

/* ========== טעינת הגדרות מהאחסון המקומי ========== */
function loadStoredSettings() {
  try {
    // Remove credentials persisted by earlier versions.
    localStorage.removeItem('transcriptionApiKey');
    localStorage.removeItem('summarizationApiKey');

    // טען העדפת מצב כהה
    const darkModePreference = localStorage.getItem('darkMode');
    if (darkModePreference === 'true') {
      document.body.classList.add('dark-mode');
      document.querySelector('.theme-toggle i').classList.replace('fa-moon', 'fa-sun');
      isDarkMode = true;
    }

    // טען העדפות נוספות
    const transcriptionQuality = localStorage.getItem('transcriptionQuality');
    if (transcriptionQuality) {
      document.getElementById('transcriptionQuality').value = transcriptionQuality;
    }

    // טען מודל סיכום מועדף
    const savedModel = localStorage.getItem('summaryModel');
    if (savedModel) {
      document.getElementById('summaryModel').value = savedModel;
    }
  } catch (error) {
    console.error('Error loading stored settings:', error);
  }
}

/* ========== הצג/הסתר מפתחות סיסמה ========== */
function togglePasswordVisibility(inputId, buttonId) {
  const input = document.getElementById(inputId);
  const button = document.getElementById(buttonId);
  const icon = button.querySelector('i');

  if (input.type === 'password') {
    input.type = 'text';
    icon.classList.replace('fa-eye', 'fa-eye-slash');
    button.innerHTML = '<i class="fas fa-eye-slash"></i> הסתר';
  } else {
    input.type = 'password';
    icon.classList.replace('fa-eye-slash', 'fa-eye');
    button.innerHTML = '<i class="fas fa-eye"></i> הצג';
  }
}

/* ========== החלפת מצב תצוגה (כהה/בהיר) ========== */
function toggleDarkMode() {
  const themeToggle = document.querySelector('.theme-toggle i');
  document.body.classList.toggle('dark-mode');

  if (document.body.classList.contains('dark-mode')) {
    themeToggle.classList.replace('fa-moon', 'fa-sun');
    isDarkMode = true;
  } else {
    themeToggle.classList.replace('fa-sun', 'fa-moon');
    isDarkMode = false;
  }

  // שמירת ההעדפה באחסון המקומי
  localStorage.setItem('darkMode', isDarkMode);
}

/* ========== יצירת פסי ויזואליזציה להקלטה ========== */
function createVisualizationBars(count) {
  const container = document.getElementById('visualizationBars');
  container.innerHTML = '';

  for (let i = 0; i < count; i++) {
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.style.height = '3px';
    container.appendChild(bar);
  }
}

/* ========== הפעלת ויזואליזציה בזמן הקלטה ========== */
function startVisualization(stream) {
  if (!audioContext) {
    audioContext = new AudioContext();
  }

  const source = audioContext.createMediaStreamSource(stream);
  audioAnalyser = audioContext.createAnalyser();
  audioAnalyser.fftSize = 256;
  source.connect(audioAnalyser);

  const bufferLength = audioAnalyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  const bars = document.querySelectorAll('.visualization-bars .bar');

  // מפסיק ויזואליזציה קודמת אם קיימת
  if (visualizationInterval) {
    clearInterval(visualizationInterval);
  }

  visualizationInterval = setInterval(() => {
    if (isRecording && !isPaused) {
      audioAnalyser.getByteFrequencyData(dataArray);

      for (let i = 0; i < bars.length; i++) {
        const barIndex = Math.floor(i * (bufferLength / bars.length));
        const barHeight = Math.max(3, dataArray[barIndex] / 2); // מינימום גובה 3px
        bars[i].style.height = barHeight + 'px';
      }
  } else if (isPaused) {
      // בזמן השהייה, פסים ברמה נמוכה
      for (let i = 0; i < bars.length; i++) {
        bars[i].style.height = '3px';
      }
    }
  }, 50);
}

/* ========== עדכון טיימר הקלטה ========== */
function updateRecordingTimer() {
  if (isRecording && !isPaused) {
    recordSeconds++;
    const minutes = Math.floor(recordSeconds / 60).toString().padStart(2, '0');
    const seconds = (recordSeconds % 60).toString().padStart(2, '0');
    document.getElementById('recordTimer').textContent = `${minutes}:${seconds}`;
  }
}

/* ========== פונקציית הודעות ========== */
function showMessage(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  let icon = 'info-circle';
  if (type === 'success') icon = 'check-circle';
  if (type === 'warning') icon = 'exclamation-triangle';
  if (type === 'error') icon = 'exclamation-circle';

  toast.innerHTML = `
    <div class="toast-icon"><i class="fas fa-${icon}"></i></div>
    <div class="toast-message"></div>
    <button class="toast-close"><i class="fas fa-times"></i></button>
  `;

  toast.querySelector('.toast-message').textContent = message;
  toast.querySelector('.toast-close').addEventListener('click', () => {
    toast.style.animation = 'toastOut 0.3s forwards';
  });
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s forwards';
    setTimeout(() => {
      container.removeChild(toast);
    }, 300);
  }, duration);
}

/* ========== מעדכן את המדרגות (stepper) ========== */
function updateSteps(stepNumber) {
  document.querySelectorAll('.step').forEach((step, index) => {
    step.classList.remove('active', 'completed');
    if (index + 1 < stepNumber) {
      step.classList.add('completed');
    } else if (index + 1 === stepNumber) {
      step.classList.add('active');
    }
  });
}

/* ========== רענון האפליקציה ========== */
function refreshApp() {
  if (confirm('האם אתה בטוח שברצונך לרענן את האפליקציה? נתונים שלא נשמרו יאבדו.')) {
    // שמור את מפתחות ה-API
    const apiKey = document.getElementById('apiKeyInput').value;
    const summKey = document.getElementById('summarizationApiKeyInput').value;

    // איפוס מצב האפליקציה
    audioBlob = null;
    selectedFile = null;
    uploadedTextContent = "";
    transcriptionResult = null;
    window.finalTranscription = "";

    // איפוס רכיבי ממשק
    document.getElementById('transcriptionCard').classList.remove('has-content');
    document.getElementById('srtTranscription').innerHTML = '';
    document.getElementById('plainTextTranscription').textContent = '';
    document.getElementById('editableTranscription').value = '';
    document.getElementById('fileDetails').innerHTML = '';
    document.getElementById('textFileDetails').innerHTML = '';
    document.getElementById('recordingStatus').style.display = 'none';
    document.getElementById('audioFile').value = '';
    document.getElementById('textFile').value = '';

    // חזרה לשלב 1
    updateSteps(1);

    // הצג הודעת הצלחה
    showMessage('✅ האפליקציה אופסה בהצלחה!', 'success');
  }
}

/* ========== בדיקת תקינות מפתחות API ========== */
async function testApiKeys() {
  const inputApiKey = document.getElementById('apiKeyInput').value.trim();
  const inputSummKey = document.getElementById('summarizationApiKeyInput').value.trim();

  if (!inputApiKey) {
    showMessage('אנא הזן מפתח תמלול תקין', 'warning');
    return;
  }

  if (!inputSummKey) {
    showMessage('אנא הזן מפתח סיכום תקין', 'warning');
    return;
  }

  showMessage('בודק תקינות מפתחות...', 'info');
  document.getElementById('loader').style.display = 'block';

  try {
    // בדיקת מפתח תמלול
    if (!inputApiKey.startsWith('gsk_')) {
      throw new Error('מפתח התמלול אינו בפורמט הנכון. מפתחות Groq מתחילים ב-gsk_');
    }

    // בדיקת מפתח סיכום
    if (!inputSummKey.startsWith('sk-')) {
      throw new Error('מפתח הסיכום אינו בפורמט הנכון. מפתחות OpenRouter מתחילים ב-sk-');
    }

    showMessage('✅ המפתחות נראים תקינים!', 'success');
  } catch (error) {
    showMessage(`❌ שגיאה: ${error.message}`, 'error');
  } finally {
    document.getElementById('loader').style.display = 'none';
  }
}

/* ========== שמירת מפתחות API ========== */
function saveApiKeys() {
  const inputApiKey = document.getElementById('apiKeyInput').value.trim();
  const inputSummKey = document.getElementById('summarizationApiKeyInput').value.trim();

  if (!inputApiKey) {
    showMessage('אנא הזן מפתח תמלול תקין', 'warning');
    return;
  }

  if (!inputSummKey) {
    showMessage('אנא הזן מפתח סיכום תקין', 'warning');
    return;
  }

  apiKey = inputApiKey;
  summarizationApiKey = inputSummKey;

  try {
    localStorage.setItem('transcriptionQuality', document.getElementById('transcriptionQuality').value);
    localStorage.setItem('summaryModel', document.getElementById('summaryModel').value);
  } catch (error) {
    console.error('Error saving preferences:', error);
  }

  showMessage('✅ המפתחות זמינים בדף הזה עד לטעינתו מחדש.', 'success');
  toggleApiGuide();
}

/* ========== API Guide לתמלול וסיכום ========== */
function toggleApiGuide() {
  document.getElementById('apiGuideContainer').classList.toggle('show');
}

/* ========== בחירת מקור אודיו ========== */
function toggleAudioSelection() {
  document.getElementById('audioSelectionContainer').classList.toggle('show');
  updateSteps(1);
}

function showAudioTab(tabName) {
  document.querySelectorAll('.audio-tab-button').forEach((btn) => btn.classList.remove('active'));
  document.querySelectorAll('.audio-tab-content').forEach((tab) => tab.classList.remove('show'));
  document.querySelector(`.audio-tab-button[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`${tabName}InputTab`).classList.add('show');
  audioSource = tabName;
  document.getElementById('audioConfirmButtons').classList.add('show');

  if (tabName === 'file') {
    selectedFile = null;
    document.getElementById('audioFile').value = '';
    document.getElementById('fileDetails').innerHTML = '';
  } else if (tabName === 'text') {
    selectedFile = null;
    document.getElementById('textFile').value = '';
    document.getElementById('textFileDetails').innerHTML = '';
  } else if (tabName === 'record') {
    if (!audioBlob) {
      document.getElementById('recordVisualization').classList.remove('active');
      document.getElementById('recordTimer').classList.remove('active');
    }
    updateRecordingStatus();
  }
}

function showFileDetails(id, details) {
  const container = document.getElementById(id);
  container.replaceChildren();
  details.forEach(([label, value], index) => {
    if (index > 0) container.append(document.createElement('br'));
    const title = document.createElement('strong');
    title.textContent = label;
    container.append(title, ' ' + value);
  });
}

function handleFileSelect(event) {
  selectedFile = event.target.files[0];
  if (selectedFile) {
    const fileSize = (selectedFile.size / (1024 * 1024)).toFixed(2);
    let duration = '';

    // נסיון להשיג את משך הקובץ
    const audio = new Audio();
    audio.src = URL.createObjectURL(selectedFile);

    audio.addEventListener('loadedmetadata', function() {
      const minutes = Math.floor(audio.duration / 60);
      const seconds = Math.floor(audio.duration % 60);
      duration = `${minutes}:${seconds.toString().padStart(2, '0')}`;

      showFileDetails('fileDetails', [
        ['שם הקובץ:', selectedFile.name],
        ['גודל:', fileSize + ' MB'],
        ['אורך:', duration],
        ['סוג:', selectedFile.type],
      ]);
    });

    showMessage(`✅ נבחר קובץ: ${selectedFile.name}`, 'success');
  }
}

function handleTextFileSelect(event) {
  selectedFile = event.target.files[0];
  if (selectedFile) {
    const fileSize = (selectedFile.size / 1024).toFixed(2);
    let fileType = selectedFile.type;
    if (!fileType) {
      const extension = selectedFile.name.split('.').pop().toLowerCase();
      if (extension === 'srt') fileType = 'כתוביות SRT';
      else if (extension === 'txt') fileType = 'טקסט רגיל';
      else fileType = 'לא ידוע';
    }

    showFileDetails('textFileDetails', [
      ['שם הקובץ:', selectedFile.name],
      ['גודל:', fileSize + ' KB'],
      ['סוג:', fileType],
    ]);

    const reader = new FileReader();
    reader.onload = function (e) {
      uploadedTextContent = e.target.result.trim();
    };
    reader.readAsText(selectedFile);

    showMessage(`✅ נבחר קובץ: ${selectedFile.name}`, 'success');
  }
}

function cancelAudio() {
  audioSource = null;
  selectedFile = null;
  audioBlob = null;
  document.getElementById('audioFile').value = '';
  document.getElementById('textFile').value = '';
  document.getElementById('fileDetails').innerHTML = '';
  document.getElementById('textFileDetails').innerHTML = '';
  updateRecordingStatus();
  document.getElementById('audioConfirmButtons').classList.remove('show');
  showMessage('⚠️ בוטל. ניתן לבחור מקור אודיו מחדש.', 'warning');
}

function confirmAudioInput() {
  if (audioSource === 'file') {
    if (!selectedFile) {
      showMessage('⚠️ אנא בחר קובץ אודיו', 'warning');
      return;
    }
    showMessage(`✅ נבחר קובץ: ${selectedFile.name}`, 'success');
  } else if (audioSource === 'record') {
    if (!audioBlob) {
      showMessage('⚠️ לא נמצאה הקלטה. אנא הקלט שוב.', 'warning');
      return;
    }
    selectedFile = new File([audioBlob], 'recorded_audio.wav', { type: 'audio/wav' });
    showMessage('🎤 ההקלטה מוכנה לתמלול.', 'success');
  } else if (audioSource === 'text') {
    if (!selectedFile) {
      showMessage('⚠️ אנא בחר קובץ טקסט', 'warning');
      return;
    }
    showMessage(`✅ נבחר קובץ: ${selectedFile.name}`, 'success');
  } else {
    showMessage('⚠️ אנא בחר מקור אודיו או טקסט', 'warning');
    return;
  }

  document.getElementById('audioConfirmButtons').classList.remove('show');
  document.getElementById('audioSelectionContainer').classList.remove('show');
  updateSteps(2);
}

/* ========== ניהול הקלטה ========== */
async function toggleRecording() {
  const recordButton = document.getElementById('recordButton');
  const pauseButton = document.getElementById('pauseRecordButton');

  if (!isRecording) {
    try {
      recordedChunks = [];
      recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(recordStream);

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        audioBlob = new Blob(recordedChunks, { type: 'audio/wav' });
        selectedFile = new File([audioBlob], 'recorded_audio.wav', { type: 'audio/wav' });

        // הצגת תצוגה מקדימה של ההקלטה
        const audioPreview = document.getElementById('recordingPreview');
        audioPreview.src = URL.createObjectURL(audioBlob);
        audioPreview.style.display = 'block';

        showMessage('✅ ההקלטה נשמרה בהצלחה!', 'success');
        updateRecordingStatus();

        // ניקוי משאבים
        if (recordStream) {
          recordStream.getTracks().forEach(track => track.stop());
        }
        if (visualizationInterval) {
          clearInterval(visualizationInterval);
        }
        if (recordTimer) {
          clearInterval(recordTimer);
        }
      };

      mediaRecorder.start();
      isRecording = true;
      isPaused = false;
      recordButton.innerHTML = '<i class="fas fa-stop"></i> סיים להקליט';
      pauseButton.disabled = false;

      // הפעלת טיימר
      recordSeconds = 0;
      document.getElementById('recordTimer').textContent = '00:00';
      document.getElementById('recordTimer').classList.add('active');
      if (recordTimer) clearInterval(recordTimer);
      recordTimer = setInterval(updateRecordingTimer, 1000);

      // הפעלת ויזואליזציה
      document.getElementById('recordVisualization').classList.add('active');
      startVisualization(recordStream);

      showMessage('🎤 ההקלטה החלה...', 'info');
    } catch (error) {
      console.error('❌ שגיאה בהקלטה:', error);
      showMessage('⚠️ לא ניתן להתחיל הקלטה. ודא שהמיקרופון מופעל.', 'error');
    }
  } else {
    mediaRecorder.stop();
    isRecording = false;
    isPaused = false;
    recordButton.innerHTML = '<i class="fas fa-microphone"></i> הקלט מחדש';
    pauseButton.innerHTML = '<i class="fas fa-pause"></i> השהה';
    pauseButton.disabled = true;
    showMessage('⏹️ ההקלטה נעצרה.', 'info');

    document.getElementById('recordVisualization').classList.remove('active');
  }
}

function pauseRecording() {
  const pauseButton = document.getElementById('pauseRecordButton');

  if (isRecording && !isPaused) {
    mediaRecorder.pause();
    isPaused = true;
    pauseButton.innerHTML = '<i class="fas fa-play"></i> המשך';
    showMessage('⏸️ ההקלטה הושהתה.', 'info');
  } else if (isRecording && isPaused) {
    mediaRecorder.resume();
    isPaused = false;
    pauseButton.innerHTML = '<i class="fas fa-pause"></i> השהה';
    showMessage('▶️ ההקלטה ממשיכה...', 'info');
  }
}

function playRecording() {
  const audioPreview = document.getElementById('recordingPreview');
  if (audioPreview.src) {
    audioPreview.play();
  }
}

function deleteRecording() {
  audioBlob = null;
  selectedFile = null;
  updateRecordingStatus();
  showMessage('🗑️ ההקלטה נמחקה.', 'info');

  const audioPreview = document.getElementById('recordingPreview');
  audioPreview.src = '';
  audioPreview.style.display = 'none';
}

function updateRecordingStatus() {
  const recordingStatus = document.getElementById('recordingStatus');
  const recordButton = document.getElementById('recordButton');
  const pauseButton = document.getElementById('pauseRecordButton');

  if (audioBlob) {
    recordingStatus.style.display = 'block';
    recordButton.innerHTML = '<i class="fas fa-microphone"></i> הקלט מחדש';
  } else {
    recordingStatus.style.display = 'none';
    recordButton.innerHTML = '<i class="fas fa-microphone"></i> התחל הקלטה';
  }

  pauseButton.disabled = true;
  pauseButton.innerHTML = '<i class="fas fa-pause"></i> השהה';
}

/* ========== תמלול ========== */
function validateAudioFile(file) {
  if (!file) throw new Error('לא נבחר קובץ');

  const validTypes = [
    'audio/wav',
    'audio/mp3',
    'audio/mpeg',
    'audio/mp4',
    'audio/webm',
    'audio/m4a',
    'audio/aac',
    'video/mp4',
    'video/webm'
  ];

  // בדיקת סוג הקובץ
  if (file.type && !validTypes.includes(file.type)) {
    // אם יש סוג קובץ מוגדר, וודא שהוא נתמך
    throw new Error(`סוג הקובץ "${file.type}" לא נתמך. אנא השתמש בקובץ אודיו או וידאו נתמך.`);
  }

  // בדיקה לפי סיומת, למקרה שסוג הקובץ לא מוגדר
  if (!file.type) {
    const ext = file.name.split('.').pop().toLowerCase();
    const validExt = ['wav', 'mp3', 'mpeg', 'mp4', 'webm', 'm4a', 'aac'];
    if (validExt.indexOf(ext) === -1) {
      throw new Error('סוג הקובץ לא נתמך (בדיקת סיומת).');
    }
  }

  // בדיקת גודל קובץ
  const maxSize = 100 * 1024 * 1024; // 100MB
  if (file.size > maxSize) {
    throw new Error('הקובץ גדול מדי (מקסימום 100MB). אנא חלק את הקובץ לחלקים קטנים יותר.');
  }

  return true;
}

/* ========== סיכום ישיר של קובץ טקסט ========== */
function summarizeTextFile() {
  if (!uploadedTextContent || !uploadedTextContent.trim()) {
    showMessage('⚠️ לא נמצא תוכן לסיכום.', 'warning');
    return;
  }

  if (!summarizationApiKey) {
    showMessage('❗ נדרש מפתח API לסיכום.', 'error');
    toggleApiGuide();
    return;
  }

  // דלג על תמלול ועבור ישירות לסיכום
  window.finalTranscription = uploadedTextContent;
  summarizeMeeting(uploadedTextContent);
}

async function transcribe() {
  updateSteps(2);

  // אם מקור הקלט הוא טקסט - עדכנו את התצוגה
  if (audioSource === 'text') {
    if (!uploadedTextContent || !uploadedTextContent.trim()) {
      showMessage('⚠️ לא נמצא תוכן לתמלול.', 'warning');
      return;
    }
    window.finalTranscription = uploadedTextContent;
    updateTranscriptionFromText();
    showMessage('✅ התמלול (טקסט) הושלם בהצלחה!', 'success');
    updateSteps(3);
    return;
  }

  if (!apiKey) {
    showMessage('❗ אנא הזן API Key לתמלול תחילה.', 'error');
    toggleApiGuide();
    return;
  }

  let audioFile;
  if (audioSource === 'file' || audioSource === 'record') {
    if (!selectedFile) {
      showMessage('⚠️ לא נמצא קובץ לתמלול. בחר מקור אודיו.', 'warning');
      toggleAudioSelection();
      return;
    }
    audioFile = selectedFile;
  } else {
    showMessage('❗ אנא בחר מקור אודיו.', 'warning');
    toggleAudioSelection();
    return;
  }

  accumulatedDuration = 0;
  showMessage('🔄 מתחיל תמלול...', 'info');
  document.getElementById('loader').style.display = 'block';
  document.getElementById('progressContainer').style.display = 'block';
  document.getElementById('transcribeButton').disabled = true;

  try {
    validateAudioFile(audioFile);
    const CHUNK_SIZE = 25 * 1024 * 1024; // 25MB לכל חלק
    const chunks = await splitAudioFile(audioFile, CHUNK_SIZE);
    transcriptionResult = { segments: [] };
    retryCount = 0; // איפוס מונה הניסיונות

    for (let i = 0; i < chunks.length; i++) {
      const chunkResult = await transcribeChunkWithRetry(chunks[i], i + 1, chunks.length);
      if (chunkResult && chunkResult.segments) {
        transcriptionResult.segments.push(...chunkResult.segments);
      }
    }

    updateTranscription();
    showMessage('✅ התמלול הושלם בהצלחה!', 'success');
    updateSteps(3);
  } catch (error) {
    console.error('❌ שגיאה בתמלול:', error);
    showMessage(`⚠️ שגיאה בתמלול: ${error.message}`, 'error');
  } finally {
    document.getElementById('loader').style.display = 'none';
    document.getElementById('progressContainer').style.display = 'none';
    document.getElementById('transcribeButton').disabled = false;
  }
}

// תמלול עם ניסיונות חוזרים
async function transcribeChunkWithRetry(chunk, chunkNumber, totalChunks) {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await transcribeChunk(chunk, chunkNumber, totalChunks);
    } catch (error) {
      attempt++;
      console.warn(`ניסיון תמלול ${attempt} נכשל:`, error);

      if (attempt < maxRetries) {
        // המתנה לפני ניסיון נוסף (זמן המתנה גדל אקספוננציאלית)
        const waitTime = 2000 * Math.pow(2, attempt - 1);
        showMessage(`ניסיון ${attempt} נכשל. מנסה שוב בעוד ${waitTime/1000} שניות...`, 'warning');
        await new Promise(r => setTimeout(r, waitTime));
      } else {
        throw error; // זריקת השגיאה אם כל הניסיונות נכשלו
      }
    }
  }
}

async function transcribeChunk(chunk, chunkNumber, totalChunks) {
  const formData = new FormData();
  formData.append('file', chunk);
  formData.append('model', 'whisper-large-v3');
  formData.append('response_format', 'verbose_json');

  // הגדרת איכות התמלול
  const quality = document.getElementById('transcriptionQuality').value;
  if (quality === 'high') {
    formData.append('temperature', '0');
  } else if (quality === 'medium') {
    formData.append('temperature', '0.2');
  } else {
    formData.append('temperature', '0.4');
  }

  // הגדרת שפה
  const selectedLanguage = document.getElementById('transcriptionLanguage').value;
  if (selectedLanguage !== 'auto') {
    formData.append('language', selectedLanguage);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const chunkProgress = (event.loaded / event.total) * 100;
        const previousChunksProgress = ((chunkNumber - 1) / totalChunks) * 100;
        const currentChunkContribution = chunkProgress / totalChunks;
        const totalProgress = previousChunksProgress + currentChunkContribution;

        const progressInfo = [
          `חלק ${chunkNumber} מתוך ${totalChunks}`,
          `התקדמות בחלק הנוכחי: ${Math.round(chunkProgress)}%`,
          `התקדמות כללית: ${Math.round(totalProgress)}%`,
        ].join('\n');
        updateProgress(totalProgress, progressInfo);
      }
    };

    xhr.onload = async () => {
      if (xhr.status === 200) {
        const response = JSON.parse(xhr.responseText);
        if (response.segments) {
          // הוסף את המשך הזמן המצטבר לכל מקטע
          response.segments = response.segments.map((segment) => ({
            ...segment,
            start: segment.start + accumulatedDuration,
            end: segment.end + accumulatedDuration,
          }));

          if (response.segments.length > 0) {
            const lastSegment = response.segments[response.segments.length - 1];
            accumulatedDuration = lastSegment.end;
          }
        }
        resolve(response);
      } else {
        let errorMessage = 'שגיאת שרת לא ידועה';
        try {
          const errorResponse = JSON.parse(xhr.responseText);
          errorMessage = errorResponse.error?.message || errorResponse.message || errorMessage;
        } catch (e) {
          errorMessage = xhr.responseText || errorMessage;
        }
        console.error('Server Error:', {
          status: xhr.status,
          message: errorMessage,
          response: xhr.responseText,
        });
        reject(new Error(`שגיאת שרת (${xhr.status}): ${errorMessage}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('שגיאת רשת - אנא בדוק את החיבור לאינטרנט'));
    };

    xhr.ontimeout = () => {
      reject(new Error('פסק זמן - הבקשה ארכה זמן רב מדי'));
    };

    xhr.open('POST', 'https://api.groq.com/openai/v1/audio/transcriptions');
    xhr.setRequestHeader('Authorization', `Bearer ${apiKey}`);
    xhr.timeout = 300000; // 5 דקות

    try {
      xhr.send(formData);
    } catch (error) {
      reject(new Error(`שגיאה בשליחת הקובץ: ${error.message}`));
    }
  });
}

async function splitAudioFile(file, chunkSize) {
  const chunks = [];
  for (let start = 0; start < file.size; start += chunkSize) {
    const chunk = file.slice(start, Math.min(start + chunkSize, file.size));
    chunks.push(
      new File(
        [chunk],
        `chunk_${chunks.length + 1}.${file.name.split('.').pop()}`,
        { type: file.type }
      )
    );
  }
  return chunks;
}
function updateTranscription() {
  if (!transcriptionResult) return;

  const transcriptionCard = document.getElementById('transcriptionCard');
  transcriptionCard.classList.add('has-content');

  let srtFormat = '';
  let plainText = '';
  let subtitleIndex = 1;
  const wordsPerSubtitle = 12;

  if (transcriptionResult.segments && transcriptionResult.segments.length > 0) {
    transcriptionResult.segments.forEach((segment) => {
      const subtitles = splitIntoSubtitles(segment.text, segment.start, segment.end, wordsPerSubtitle);
      subtitles.forEach((subtitle) => {
        srtFormat += `${subtitleIndex}\n`;
        srtFormat += `${formatTime(subtitle.start)} --> ${formatTime(subtitle.end)}\n`;
        srtFormat += `${subtitle.text}\n\n`;
        plainText += subtitle.text + ' ';
        subtitleIndex++;
      });
    });

    renderSrt(srtFormat);
    document.getElementById('plainTextTranscription').textContent = plainText.trim();
    document.getElementById('editableTranscription').value = plainText.trim();
  } else {
    document.getElementById('srtTranscription').innerHTML = '<p>לא התקבל תמלול או שהתמלול ריק</p>';
    document.getElementById('plainTextTranscription').textContent = '';
    document.getElementById('editableTranscription').value = '';
  }

  window.finalTranscription = plainText.trim();
}

// כאשר מקור הקלט הוא טקסט, עדכון התצוגה
function renderSrt(text) {
  const content = document.createElement('pre');
  content.textContent = text;
  document.getElementById('srtTranscription').replaceChildren(content);
}

function updateTranscriptionFromText() {
  document.getElementById('transcriptionCard').classList.add('has-content');
  window.finalTranscription = uploadedTextContent;
  renderSrt(uploadedTextContent);
  document.getElementById('plainTextTranscription').textContent = uploadedTextContent;
  document.getElementById('editableTranscription').value = uploadedTextContent;
}

function splitIntoSubtitles(text, startTime, endTime, maxWords) {
  const words = text.split(' ');
  const subtitles = [];
  let currentSubtitle = { text: '', start: startTime };
  let wordCount = 0;

  words.forEach((word, index) => {
    currentSubtitle.text += word + ' ';
    wordCount++;

    if (wordCount >= maxWords || index === words.length - 1) {
      const progress = index / words.length;
      const currentTime = startTime + (endTime - startTime) * progress;
      currentSubtitle.end = currentTime;
      subtitles.push({ ...currentSubtitle });

      if (index < words.length - 1) {
        currentSubtitle = {
          text: '',
          start: currentTime
        };
        wordCount = 0;
      }
    }
  });

  return subtitles;
}

function formatTime(seconds) {
  const date = new Date(seconds * 1000);
  const hours = date.getUTCHours().toString().padStart(2, '0');
  const minutes = date.getUTCMinutes().toString().padStart(2, '0');
  const secs = date.getUTCSeconds().toString().padStart(2, '0');
  const ms = date.getUTCMilliseconds().toString().padStart(3, '0');
  return `${hours}:${minutes}:${secs},${ms}`;
}

/* ========== עדכון התקדמות ========== */
function updateProgress(percent, chunkInfo = '') {
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  progressFill.style.width = `${percent}%`;
  progressText.textContent = chunkInfo || `${Math.round(percent)}%`;
}

/* ========== שמירת התמלול לאחר עריכה ========== */
function saveEditedTranscription() {
  const editedText = document.getElementById('editableTranscription').value.trim();
  if (!editedText) {
    showMessage('⚠️ לא ניתן לשמור תמלול ריק.', 'warning');
    return;
  }

  window.finalTranscription = editedText;
  document.getElementById('plainTextTranscription').textContent = editedText;
  showMessage('✅ התמלול המעודכן נשמר!', 'success');
  showTab('plainText');
}

/* ========== פונקצית API מנשק משופרת ========== */
async function makeApiRequestWithRetry(url, options, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      console.warn(`Attempt ${attempt} failed:`, error.message);

      // ניסיון חוזר רק בשגיאות רשת או שגיאות שרת 5xx
      if (!error.message.includes('5') && !error.message.includes('network')) {
        break;
      }

      // המתנה לפני ניסיון נוסף (זמן המתנה גדל אקספוננציאלית)
      if (attempt < maxRetries) {
        const waitTime = 1000 * Math.pow(2, attempt - 1);
        await new Promise(r => setTimeout(r, waitTime));
      }
    }
  }

  throw lastError;
}

/* ========== זיהוי דוברים (משופר) ========== */
async function identifySpeakers() {
  if (!window.finalTranscription) {
    showMessage('⚠️ אין תמלול לניתוח דוברים.', 'warning');
    return;
  }

  if (!summarizationApiKey) {
    showMessage('❗ נדרש מפתח API לזיהוי דוברים.', 'error');
    toggleApiGuide();
    return;
  }

  showMessage('🔍 מזהה דוברים...', 'info');
  document.getElementById('loader').style.display = 'block';

  try {
    // שיפור הבקשה לזיהוי דוברים
    const systemPrompt = `
      אתה מומחה בזיהוי דוברים שונים בתמלילים.
      עליך לנתח את התמלול ולהבחין בין דוברים שונים באופן ברור.
      עבור כל דובר, סמן "דובר X:" (מספר הדובר) בתחילת כל קטע שהוא אומר.

      הנחיות חשובות:
      1. שים לב לשינויי סגנון דיבור, נושאים, ותפקידים
      2. אם ניתן לזהות את שם הדובר או תפקידו, השתמש בו במקום "דובר X"
      3. שמור על הטקסט המקורי בדיוק
      4. אל תוסיף או תסיר תוכן
      5. אם יש בתמלול סימוני זמן, שמור עליהם

      דוגמה לפלט:
      דובר 1 (מנהל): אנחנו צריכים לעבור על הנתונים.
      דובר 2 (שיווק): התוצאות של הקמפיין האחרון הגיעו.
    `;

    // שימוש בחלוקה חכמה לחלקים עם חפיפה
    const chunks = splitTextIntoSmartChunks(window.finalTranscription, 4000);
    let processedText = '';

    for (let i = 0; i < chunks.length; i++) {
      showMessage(`מעבד חלק ${i + 1} מתוך ${chunks.length}...`, 'info');

      try {
        const options = {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${summarizationApiKey}`
          },
          body: JSON.stringify({
            model: document.getElementById('summaryModel').value,
            messages: [
              {
                role: 'system',
                content: systemPrompt
              },
              {
                role: 'user',
                content: chunks[i]
              }
            ],
            temperature: 0.2
          })
        };

        const result = await makeApiRequestWithRetry(
          'https://openrouter.ai/api/v1/chat/completions',
          options
        );

        if (!result || !result.choices || !result.choices[0]) {
          throw new Error(`תשובה לא תקינה מהשרת: ${JSON.stringify(result)}`);
        }

        const summary = result.choices[0].message.content;
        if (summary) {
          fullSummary += summary + ' ';
        } else {
          console.warn('התקבל סיכום ריק מהשרת:', result);
        }
      } catch (error) {
        console.error(`שגיאה בעיבוד חלק ${i + 1}:`, error);
        showMessage(`⚠️ שגיאה בעיבוד חלק ${i + 1}. מנסה להמשיך...`, 'warning');
      }
    }

    if (!processedText.trim()) {
      throw new Error('לא התקבל תוכן מזוהה');
    }

    // עדכון התמלול עם הדוברים המזוהים
    window.finalTranscription = processedText.trim();
    document.getElementById('plainTextTranscription').textContent = processedText.trim();
    document.getElementById('editableTranscription').value = processedText.trim();

    showMessage('✅ הדוברים זוהו והתמלול עודכן!', 'success');
    showTab('plainText');
  } catch (error) {
    console.error('שגיאה בזיהוי דוברים:', error);
    showMessage(`⚠️ שגיאה בזיהוי דוברים: ${error.message}`, 'error');
  } finally {
    document.getElementById('loader').style.display = 'none';
  }
}

/* ========== חלוקת טקסט חכמה לחלקים ========== */
function splitTextIntoSmartChunks(text, maxChunkSize) {
  // אם הטקסט קטן מספיק, אין צורך לחלק
  if (text.length <= maxChunkSize) return [text];

  // עבור טקסטים גדולים יותר, שאיפה ל-2-3 חלקים מקסימום כמבוקש
  const idealChunkSize = Math.ceil(text.length / 2);
  const chunkSize = Math.max(maxChunkSize, idealChunkSize);

  const chunks = [];
  // ניסיון לחלק בגבולות פסקאות לחלקים יותר קוהרנטיים
  const paragraphs = text.split('\n\n');
  let currentChunk = '';

  for (const paragraph of paragraphs) {
    if ((currentChunk + paragraph).length > chunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
      currentChunk = paragraph;
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
    }
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

/* ========== Tabs: החלפה בין SRT, טקסט רגיל ועריכה ========== */
function showTab(tabName) {
  document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
  document.querySelectorAll('.tab-button').forEach((b) => b.classList.remove('active'));
  document.getElementById(`${tabName}Content`).classList.add('active');
  document.querySelector(`.tab-button[data-tab="${tabName}"]`).classList.add('active');
}

function toggleTranscription(button) {
  const container = button.parentElement;
  container.classList.toggle('expanded');

  if (container.classList.contains('expanded')) {
    button.textContent = 'הסתר';
  } else {
    button.textContent = 'הצג הכל';
  }
}

function closeTranscription() {
  document.getElementById('transcriptionCard').classList.remove('has-content');
}

function copyToClipboard() {
  const activeTab = document.querySelector('.tab-content.active');
  let text;

  if (activeTab.id === 'editTextContent') {
    text = document.getElementById('editableTranscription').value;
  } else {
    text = activeTab.innerText;
  }

  navigator.clipboard.writeText(text).then(
    () => showMessage('✅ הטקסט הועתק ללוח', 'success'),
    (err) => {
      console.error('שגיאה בהעתקה:', err);
      showMessage('❌ שגיאה בהעתקה', 'error');
    }
  );
}

/* ========== הורדת התמלול בפורמטים שונים ========== */
function downloadTranscription() {
  if (!window.finalTranscription) {
    showMessage('⚠️ אין תמלול זמין להורדה', 'warning');
    return;
  }

  // בודק איזה טאב פעיל: SRT או טקסט רגיל
  let content, fileExt;

  if (document.getElementById('srtContent').classList.contains('active')) {
    content = document.getElementById('srtTranscription').innerText;
    fileExt = 'srt';
  } else if (document.getElementById('plainTextContent').classList.contains('active')) {
    content = document.getElementById('plainTextTranscription').innerText;
    fileExt = 'txt';
  } else {
    content = document.getElementById('editableTranscription').value;
    fileExt = 'txt';
  }

  const date = new Date().toISOString().split('T')[0];
  downloadContent(content, `transcription_${date}.${fileExt}`);
  showMessage(`✅ התמלול הורד כקובץ .${fileExt}`, 'success');
}

function downloadTranscriptionAsWord() {
  if (!window.finalTranscription) {
    showMessage('⚠️ אין תמלול זמין להורדה', 'warning');
    return;
  }

  // יצירת מסמך Word בעזרת ספריית docx.js
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = docx;

  // קביעת התוכן לפי הטאב הפעיל
  let content;

  if (document.getElementById('srtContent').classList.contains('active')) {
    content = document.getElementById('srtTranscription').innerText;
  } else if (document.getElementById('plainTextContent').classList.contains('active')) {
    content = document.getElementById('plainTextTranscription').innerText;
  } else {
    content = document.getElementById('editableTranscription').value;
  }

  try {
    // פיצול לפסקאות
    const paragraphs = content.split('\n').map(line =>
      new Paragraph({
        children: [new TextRun({ text: line, size: 24 })],
        spacing: { line: 360 }, // שורה וחצי
        bidirectional: true,  // תמיכה ב-RTL
        alignment: 'right'    // יישור לימין לעברית
      })
    );

    // יצירת המסמך
    const doc = new Document({
      sections: [{
        properties: {
          page: {
            margin: {
              top: 1440,
              right: 1440,
              bottom: 1440,
              left: 1440
            }
          }
        },
        children: paragraphs
      }]
    });

    // יצוא המסמך
    Packer.toBlob(doc).then(blob => {
      const date = new Date().toISOString().split('T')[0];
      downloadBlob(blob, `transcription_${date}.docx`);
      showMessage('✅ התמלול הורד כקובץ Word', 'success');
    }).catch(error => {
      console.error('Error generating Word document:', error);
      showMessage('❌ שגיאה ביצירת מסמך Word', 'error');
    });
  } catch (error) {
    console.error('Error creating Word document:', error);
    showMessage('❌ שגיאה ביצירת מסמך Word', 'error');
  }
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function downloadContent(content, fileName) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, fileName);
}

/* ========== סיכום פגישה ========== */
async function summarizeMeeting(text = '') {
  updateSteps(4);

  if (!text.trim()) {
    text = window.finalTranscription || '';
  }

  if (!text.trim()) {
    showMessage('⚠️ אין תוכן זמין לסיכום.', 'warning');
    return;
  }

  if (!summarizationApiKey) {
    showMessage('❗ נדרש מפתח API לסיכום.', 'error');
    toggleApiGuide();
    return;
  }

  showMessage('🔄 מכין סיכום תמלול...', 'info');
  document.getElementById('loader').style.display = 'block';

  try {
    // שימוש בחלוקה חכמה כדי למנוע סיכומים מפוצלים
    let chunks = splitTextIntoSmartChunks(text, 4000);
    // במידה ואפשר, השתמש במקסימום 2 חלקים
    if (chunks.length > 2) {
      chunks = splitTextIntoSmartChunks(text, Math.ceil(text.length / 2));
    }

    let fullSummary = '';

    for (let i = 0; i < chunks.length; i++) {
      showMessage(`מסכם חלק ${i + 1} מתוך ${chunks.length}...`, 'info');

      try {
        const options = {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${summarizationApiKey}`
          },
          body: JSON.stringify({
            model: document.getElementById('summaryModel').value,
            messages: [
              {
                role: 'system',
                content: 'אתה עוזר לסיכום טקסט בעברית. סכם את הטקסט בפורמט מובנה עם כותרות, רשימות ומסקנות. הסיכום צריך להיות מפורט אך תמציתי וממוקד בנקודות העיקריות.'
              },
              {
                role: 'user',
                content: chunks[i]
              }
            ],
            temperature: 0.2
          })
        };

        const result = await makeApiRequestWithRetry(
          'https://openrouter.ai/api/v1/chat/completions',
          options
        );

        const summary = result.choices[0].message.content;
        if (summary) {
          fullSummary += summary + ' ';
        }
      } catch (error) {
        console.error(`שגיאה בסיכום חלק ${i + 1}:`, error);
        showMessage(`⚠️ שגיאה בסיכום חלק ${i + 1}. מנסה להמשיך...`, 'warning');
      }
    }

    if (!fullSummary.trim()) {
      throw new Error('לא התקבל סיכום מהשרת');
    }

    document.getElementById('summaryContent').textContent = fullSummary;
    document.getElementById('summaryPopup').style.display = 'flex';
  } catch (error) {
    console.error('שגיאה בהכנת סיכום הפגישה:', error);
    showMessage(`⚠️ שגיאה בהכנת סיכום הפגישה: ${error.message}`, 'error');
  } finally {
    document.getElementById('loader').style.display = 'none';
  }
}

/* ========== הורדת סיכום הפגישה ========== */
function downloadSummary() {
  const content = document.getElementById('summaryContent').innerText;
  const date = new Date().toISOString().split('T')[0];
  downloadContent(content, `summary_${date}.txt`);
  showMessage('✅ הסיכום הורד כקובץ טקסט', 'success');
}

/* ========== שליחת סיכום במייל ========== */
function sendSummaryByEmail() {
  const subject = encodeURIComponent('סיכום פגישה');
  const body = encodeURIComponent(document.getElementById('summaryContent').innerText);
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
  updateSteps(5);
}

/* ========== תרגום סיכום ========== */
async function translateSummary() {
  const summaryContent = document.getElementById('summaryContent').innerText;

  if (!summaryContent) {
    showMessage('⚠️ אין סיכום לתרגום.', 'warning');
    return;
  }

  if (!summarizationApiKey) {
    showMessage('❗ נדרש מפתח API לתרגום.', 'error');
    toggleApiGuide();
    return;
  }

  // שאל את המשתמש לאיזו שפה לתרגם
  const language = prompt('לאיזו שפה לתרגם את הסיכום? (אנגלית, ערבית, רוסית, וכו\')', 'אנגלית');

  if (!language) return;

  showMessage(`🔄 מתרגם לשפה: ${language}...`, 'info');
  document.getElementById('loader').style.display = 'block';

  try {
    // חלוקה חכמה של הטקסט
    const chunks = splitTextIntoSmartChunks(summaryContent, 2000);
    let translatedText = '';

    for (let i = 0; i < chunks.length; i++) {
      showMessage(`מתרגם חלק ${i + 1} מתוך ${chunks.length}...`, 'info');

      try {
        const options = {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${summarizationApiKey}`
          },
          body: JSON.stringify({
            model: document.getElementById('summaryModel').value,
            messages: [
              {
                role: 'system',
                content: `אתה מתרגם מקצועי. תרגם את הטקסט הבא מעברית ל${language}. שמור על פורמט הטקסט המקורי.`
              },
              {
                role: 'user',
                content: chunks[i]
              }
            ],
            temperature: 0.1
          })
        };

        const result = await makeApiRequestWithRetry(
          'https://openrouter.ai/api/v1/chat/completions',
          options
        );

        translatedText += result.choices[0].message.content + ' ';
      } catch (error) {
          console.error(`שגיאה בתרגום חלק ${i + 1}:`, error);
        showMessage(`⚠️ שגיאה בתרגום חלק ${i + 1}. מנסה להמשיך...`, 'warning');
      }
    }

    if (!translatedText.trim()) {
      throw new Error('לא התקבל תרגום');
    }

    // עדכון התוכן עם התרגום
    document.getElementById('summaryContent').textContent = translatedText.trim();

    showMessage(`✅ הסיכום תורגם ל${language} בהצלחה!`, 'success');
  } catch (error) {
    console.error('שגיאה בתרגום:', error);
    showMessage(`⚠️ שגיאה בתרגום: ${error.message}`, 'error');
  } finally {
    document.getElementById('loader').style.display = 'none';
  }
}

/* ========== סגירת פופאפים ========== */
function closePopup(popupId) {
  document.getElementById(popupId).style.display = 'none';
}
