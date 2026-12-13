// Teacher account details for demonstration

const teachers = [
    {
        name: "Roshan",
        password: "Roshan@89",
        grades: ["8", "9"]
    }
];

// Teacher login

document.getElementById("teacherLoginForm")
.addEventListener("submit", function(event) {

    event.preventDefault();

    const name = document.getElementById("teacherName")
        .value.trim();

    const password = document.getElementById("teacherPassword")
        .value;

    const teacher = teachers.find(function(item) {

        return item.name.toLowerCase() === name.toLowerCase()
            && item.password === password;

    });

    if (teacher) {

        localStorage.setItem(
            "loggedInTeacher",
            JSON.stringify(teacher)
        );

        window.location.href = "teacher-dashboard.html";

    } else {

        document.getElementById("loginMessage").innerText =
            "Invalid teacher name or password!";

    }

});