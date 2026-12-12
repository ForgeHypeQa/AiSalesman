/* Start the demo. */
load();
if (location.hash === '#seller') UI.view = 'studio';
else if (location.hash === '#chat') UI.view = 'chat';
render();
