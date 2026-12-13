// Open different portals
function openPortal(role) {

    if (role === "student") {
        window.location.href = "student-login.html";
    }

    else if (role === "teacher") {
    window.location.href = "teacher-dashboard.html";
}
    else if (role === "parent") {
        alert("Parent Portal is coming soon!");
    }
}

// Display dashboard messages
function showMessage(section) {
    alert(section + " feature will be available soon!");
}

// Student login
function studentLogin(event) {

    event.preventDefault();

    const studentId = document.getElementById("studentId").value;
    const password = document.getElementById("studentPassword").value;

    if (studentId === "STU001" && password === "Student@123") {

        

        window.location.href = "student-dashboard.html";

    } else {

        document.getElementById("loginMessage").innerText =
            "Invalid Student ID or Password!";
    }
}