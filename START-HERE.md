Extract the ZIP and upload the contents to a new private GitHub repository. Keep render.yaml and package.json at the root. Do not upload any .env file or local scores.

In the Render dashboard choose New > Blueprint, connect the repository, check the free plan and deploy. Open the generated HTTPS link. Try two devices with a private room. The frontend and Socket.IO use the same address. Leave CLIENT_ORIGIN and VITE_SOCKET_URL unset for this setup.

This is a playtest configuration. Room state and online rankings reset on restart. See README for persistent storage and custom domains. Your original Vercel site stays separate.
