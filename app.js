function openTask(taskName) {
  alert(taskName + " section is coming soon!");
}

function showMessage(message) {
  alert(message);
}
function toggleMenu() {
  document.getElementById("sideMenu").classList.toggle("open");
}

function toggleActivities() {
  document.getElementById("activityList").classList.toggle("show");
}
function showDashboard() {
  document.getElementById("welcomePage").style.display = "none";
  document.getElementById("dashboardContent").style.display = "block";
  document.getElementById("taskPage").style.display = "none";

  const menu = document.getElementById("sideMenu");
  if (menu) {
    menu.classList.remove("open");
  }

  window.scrollTo(0, 0);
}