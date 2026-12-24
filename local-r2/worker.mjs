// Wrangler serves the local R2 endpoints. No application proxy or remote binding.
const worker = {
  fetch() {
    return new Response("Local R2 demo", { status: 200 });
  },
};

export default worker;
