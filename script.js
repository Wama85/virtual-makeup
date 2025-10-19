//--Desarrollado por Wilner Mena --

const mediapipeBase = "https://cdn.jsdelivr.net/npm/@mediapipe";

const faceMeshScript = document.createElement("script");
faceMeshScript.src = `${mediapipeBase}/face_mesh/face_mesh.js`;
document.head.appendChild(faceMeshScript);

const cameraScript = document.createElement("script");
cameraScript.src = `${mediapipeBase}/camera_utils/camera_utils.js`;
document.head.appendChild(cameraScript);

Promise.all([
  new Promise(resolve => faceMeshScript.onload = resolve),
  new Promise(resolve => cameraScript.onload = resolve)
]).then(() => {
  const videoElement = document.getElementById("camera");
  const canvasElement = document.getElementById("output");
  const canvasCtx = canvasElement.getContext("2d");

  // --- Parámetros de control ---
  let scaleFactor = 1.0;
  let opacity = 0.7;
  let currentImage = new Image();
  currentImage.src = "images/floral.png";

  // --- Variables de posición ---
  let faceWidth = 0;
  let faceHeight = 0;
  let imageX = 0;
  let imageY = 0;
  let isDragging = false;
  let startX = 0;
  let startY = 0;

  // --- Anclaje facial ---
  let anchorLandmarkIndex = null; // índice del punto del rostro al que se ancla
  let offsetFromLandmark = { x: 0, y: 0 };

  // =========================
  //   SELECCIÓN DE MODELO
  // =========================
  document.querySelectorAll(".model").forEach(btn => {
    btn.addEventListener("click", () => {
      currentImage.src = "images/" + btn.getAttribute("data-figure");
      document.querySelectorAll(".model").forEach(b => b.style.opacity = "1");
      btn.style.opacity = "0.6";
      // Reinicia el anclaje
      anchorLandmarkIndex = null;
    });
  });

  // =========================
  //   ESCALA Y OPACIDAD
  // =========================
  document.getElementById("scale-up").addEventListener("click", () => {
    scaleFactor = Math.min(scaleFactor + 0.1, 2.0);
  });
  document.getElementById("scale-down").addEventListener("click", () => {
    scaleFactor = Math.max(scaleFactor - 0.1, 0.5);
  });
  document.getElementById("opacity").addEventListener("input", e => {
    opacity = parseFloat(e.target.value);
  });

  // =========================
  //   CONTROL DE MOUSE
  // =========================
  canvasElement.addEventListener("mousedown", e => {
    const rect = canvasElement.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Agrandamos el área clickeable
    const margin = 50;
    if (
      mouseX >= imageX - margin &&
      mouseX <= imageX + faceWidth + margin &&
      mouseY >= imageY - margin &&
      mouseY <= imageY + faceHeight + margin
    ) {
      isDragging = true;
      startX = mouseX - imageX;
      startY = mouseY - imageY;
      anchorLandmarkIndex = null; // se desancla al mover
    }
  });

  canvasElement.addEventListener("mousemove", e => {
    if (isDragging) {
      const rect = canvasElement.getBoundingClientRect();
      imageX = e.clientX - rect.left - startX;
      imageY = e.clientY - rect.top - startY;
    }
  });

  canvasElement.addEventListener("mouseup", e => {
    if (isDragging) {
      isDragging = false;
      // Determinar el punto facial más cercano donde se soltó
      if (lastFaceLandmarks.length > 0) {
        const rect = canvasElement.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        let minDist = Infinity;
        let closestIndex = null;
        const face = lastFaceLandmarks[0];
        for (let i = 0; i < face.length; i++) {
          const px = face[i].x * canvasElement.width;
          const py = face[i].y * canvasElement.height;
          const dist = Math.hypot(mouseX - px, mouseY - py);
          if (dist < minDist) {
            minDist = dist;
            closestIndex = i;
          }
        }

        if (closestIndex !== null) {
          anchorLandmarkIndex = closestIndex;
          offsetFromLandmark.x = imageX - (face[closestIndex].x * canvasElement.width);
          offsetFromLandmark.y = imageY - (face[closestIndex].y * canvasElement.height);
        }
      }
    }
  });

  canvasElement.addEventListener("mouseleave", () => { isDragging = false; });

  // =========================
  //   MEDIA PIPE
  // =========================
  const faceMesh = new FaceMesh({
    locateFile: (file) => `${mediapipeBase}/face_mesh/${file}`,
  });
  faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  let lastFaceLandmarks = [];

  faceMesh.onResults(results => {
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
      lastFaceLandmarks = results.multiFaceLandmarks;
      const face = results.multiFaceLandmarks[0];
      const nose = face[1];
      const leftCheek = face[234];
      const rightCheek = face[454];

      faceWidth = Math.abs(rightCheek.x - leftCheek.x) * canvasElement.width * 1.1 * scaleFactor;
      faceHeight = faceWidth;

      // Si no está anclado y no se ha movido, centrar por defecto
      if (imageX === 0 && imageY === 0 && !anchorLandmarkIndex) {
        imageX = (nose.x * canvasElement.width) - faceWidth / 2;
        imageY = (nose.y * canvasElement.height) - faceHeight * 0.6;
      }

      // Si está anclado, seguir al landmark
      if (anchorLandmarkIndex !== null) {
        const lm = face[anchorLandmarkIndex];
        imageX = lm.x * canvasElement.width + offsetFromLandmark.x;
        imageY = lm.y * canvasElement.height + offsetFromLandmark.y;
      }

      // Dibujar imagen
      canvasCtx.globalAlpha = opacity;
      canvasCtx.drawImage(currentImage, imageX, imageY, faceWidth, faceHeight);
      canvasCtx.globalAlpha = 1.0;
    }

    canvasCtx.restore();
  });

  const camera = new Camera(videoElement, {
    onFrame: async () => {
      await faceMesh.send({ image: videoElement });
    },
    width: 480,
    height: 360,
  });
  camera.start();
});
