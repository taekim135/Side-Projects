
let lang = "en";
function Language(){
    lang = lang === 'en' ? 'kr' : "en";
    document.querySelectorAll("[data-en]").forEach(el =>{
        el.textContent = el.dataset[lang];
    })
}

const languageButton = document.getElementById("language")
languageButton.addEventListener("click", Language)


const copyEmail = async () => {
    const email = document.getElementById('email').textContent.trim();

    try {
        await navigator.clipboard.writeText(email);
        document.getElementById("clipboard").src = "/check.svg";

    } catch (err) {
        document.getElementById("clipboard").src = "/x.svg";
    }
}


const emailButton = document.getElementById('clipCopy')
emailButton.addEventListener("click", copyEmail)


// --------------------------------------------------------------------------

const showMenu = () => {
    const menuStatus = document.getElementById("menu")
    menuStatus.classList.toggle("open")
}

const menuButton = document.getElementById("menuButton")
menuButton.addEventListener("click", showMenu)