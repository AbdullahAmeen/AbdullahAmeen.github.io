
$(document).ready(function(){
  // Add smooth scrolling to all links
  $("a").on('click', function(event) {

    // Make sure this.hash has a value before overriding default behavior
    if (this.hash !== "") {
      // Prevent default anchor click behavior
      event.preventDefault();

      // Store hash
      var hash = this.hash;

      // Using jQuery's animate() method to add smooth page scroll
      // The optional number (800) specifies the number of milliseconds it takes to scroll to the specified area
      $('html, body').animate({
        scrollTop: $(hash).offset().top
      }, 0, function(){

        // Add hash (#) to URL when done scrolling (default click behavior)
        window.location.hash = hash;
      });
    } // End if
  });
});

$(function () {
  $('[data-toggle="tooltip"]').tooltip()
})

var typed = new Typed(".headersecondline", {
  strings:["Hello, Abdullah Ameen is a Geospatial and Civil Engineer with over 20 Years of Experience in Geospatial Analysis, <br> Program/Construction Management and International Development. <br>  Scroll down to learn more about his work."],
  typeSpeed: 60,
  backSpeed:5,
  loop: 3,
  showCursor: false,

});

// Project category filter: show only the cards whose data-category includes the chosen one
(function () {
  var buttons = document.querySelectorAll('.filter-btn');
  var projects = document.querySelectorAll('#projectGrid .project');
  if (!buttons.length) return;

  function inCategory(project, filter) {
    return filter === 'all' || project.dataset.category.split(' ').indexOf(filter) !== -1;
  }

  // show how many projects each category has
  buttons.forEach(function (btn) {
    var n = 0;
    projects.forEach(function (p) { if (inCategory(p, btn.dataset.filter)) n++; });
    btn.querySelector('.count').textContent = '(' + n + ')';
  });

  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var filter = btn.dataset.filter;
      buttons.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on);
      });
      projects.forEach(function (p) {
        p.classList.toggle('is-hidden', !inCategory(p, filter));
      });
    });
  });
})();

document.getElementById('contactForm').addEventListener('submit', function(event) {
  event.preventDefault();
  
  fetch(event.target.action, {
      method: 'POST',
      body: new FormData(event.target),
      headers: { 'Accept': 'application/json' }
  }).then(response => {
      if (response.ok) {
          document.getElementById('confirmationMessage').innerText = "Thank you for your message!";
          document.getElementById('contactForm').reset();
      } else {
          document.getElementById('confirmationMessage').innerText = "Oops! Something went wrong. Please try again.";
      }
  }).catch(error => {
      document.getElementById('confirmationMessage').innerText = "Oops! There was a problem.";
  });
});


