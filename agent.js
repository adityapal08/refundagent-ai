import readline from "node:readline/promises";//for input from terminal
import * as z from "zod";
import { tool, createAgent, humanInTheLoopMiddleware } from "langchain";
import { ChatGroq } from "@langchain/groq";
import { MemorySaver, Command } from "@langchain/langgraph";
//import { marked } from "marked";
//import TerminalRenderer from "marked-terminal";

// ---------------- GMAIL DATA (YOUR STYLE) ----------------
const gmailEmails = {
  messages: [
    {
      id: "18c3f2a1b5d6e789",
      threadId: "18c3f2a1b5d6e789",
      labelIds: ["INBOX", "UNREAD"],
      snippet: "I would like to request a refund for the JavaScript course",
      payload: {
        headers: [
          { name: "From", value: "john.doe@example.com" },
          { name: "Subject", value: "Refund Request - JavaScript Course" },
        ],
        body: {
          data: Buffer.from("Please refund my course").toString("base64"),
        },
      },
    },
    {
      id: "18c3e8f9a2c4b567",
      threadId: "18c3e8f9a2c4b567",
      labelIds: ["INBOX"],
      snippet: "Order confirmation for React course",
      payload: {
        headers: [
          { name: "From", value: "noreply@codersgyan.com" },
          { name: "Subject", value: "Order Confirmation" },
        ],
        body: {
          data: Buffer.from("Thanks for your purchase").toString("base64"),
        },
      },
    },
    {
      id: "18c3d5b8e1f3a456",
      threadId: "18c3d5b8e1f3a456",
      labelIds: ["INBOX", "UNREAD"],
      snippet: "Need refund for Full Stack course",
      payload: {
        headers: [
          { name: "From", value: "mike.chen@example.com" },
          { name: "Subject", value: "Refund Needed" },
        ],
        body: {
          data: Buffer.from("Kindly process refund").toString("base64"),
        },
      },
    },
  ],
};

// ---------------- LLM ----------------
const llm = new ChatGroq({
  model: "openai/gpt-oss-120b",
  temperature: 0,
});

// ---------------- TOOL 1: GET EMAILS ----------------
const getEmails = tool(
  async () => {
    return JSON.stringify(gmailEmails.messages);
  },
  {
    name: "getEmails",
    description: "Fetch all inbox emails",
    schema: z.object({}),
  },
);

// ---------------- TOOL 2: PROCESS REFUND ----------------
const refundTool = tool(
  async ({ emails }) => {
    return `Refund processed for emails: ${emails.join(", ")}`;
  },
  {
    name: "refundTool",
    description: "Process refund for selected email IDs",
    schema: z.object({
      emails: z.array(z.string()),
    }),
  },
);

// ---------------- AGENT ----------------
const agent = createAgent({
  model: llm,
  tools: [getEmails, refundTool],
  middleware: [
    humanInTheLoopMiddleware({
      interruptOn: { refundTool: true },
      descriptionPrefix: "Refund pending approval",
    }),
  ],
  checkpointer: new MemorySaver(),
});

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  let interrupts = [];

  // ---------------- RUN ----------------
  while (true) {
    const query = await rl.question("You:");
    if (query === "/bye") break;
    const result = await agent.invoke(
      interrupts.length
        ? new Command({
            resume: {
              [interrupts?.[0]?.id]: {
                decisions: [{ type: query === "1" ? "approve" : "reject" }],
              },
            },
          })
        : {
            messages: [
              {
                role: "user",
                content: query,
              },
            ],
          },
      { configurable: { thread_id: "1" } },
    );
    interrupts = [];
    // const formatted = marked.setOptions({
    // renderer: new TerminalRenderer(),
    //});
    let output = "";
    if (result?.__interrupt__?.length) {
      interrupts.push(result.__interrupt__[0]);
      output +=
        result.__interrupt__[0].value.actionRequests[0].description + "\n\n";
      output += "Choose: \n";

      output += result.__interrupt__[0].value.reviewConfigs[0].allowedDecisions
        .filter((decision) => decision !== "edit")
        .map((decision, idx) => `${idx + 1}. ${decision}`)
        .join("\n");
    } else {
      output += result.messages[result.messages.length - 1].content;
    }

    // console.log(formatted(output));
    console.log(output);
  }
  rl.close();
}
main();
