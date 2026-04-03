# Custom-EventLoop-Visualizer

An interactive visual tool to understand how the JavaScript Event Loop works under the hood.
This project simulates execution of synchronous code, microtasks (Promises), and macrotasks (setTimeout) step-by-step.

🌐 Live Demo

🔗 https://custom-eventloop-visualizer.netlify.app

📌 Features
🎯 Step-by-step execution of JavaScript code
🧠 Visual representation of:
Call Stack
Web APIs (simulated)
Task Queue (Macrotasks)
Microtask Queue
Event Loop
▶️ Run / ⏸ Pause / ⏭ Step controls
⚡ Adjustable execution speed
🖥️ Built-in console output viewer
✨ Highlighted active components during execution
🔄 Reset and replay functionality

🧩 How It Works
User writes JavaScript code.
The code is executed using a custom simulation engine.
Browser APIs are mocked:
setTimeout → Task Queue
Promise.then → Microtask Queue
The simulator:
Executes synchronous code first
Processes microtasks before macrotasks
Updates UI at every step

🛠️ Tech Stack
HTML5
CSS3 (Custom UI + Animations)
Javascript
