import express from "express";

const app = express();
app.get("/healthz", (req, res) => {
  res.send("OK");
});
app.get("/", (req, res) => {
  res.send("Hello, world!");
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

