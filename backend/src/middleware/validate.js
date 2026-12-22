// Checks req.body against a zod schema before the controller runs.
// Bad input is rejected with 400 here, so controllers only ever see clean, typed data.
export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const first = result.error.issues[0];
    return res.status(400).json({ error: `${first.path.join(".") || "input"}: ${first.message}` });
  }
  req.body = result.data;
  next();
};
