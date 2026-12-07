"use client";
import "./faq.css";

export default function FAQ() {
  const faqs = [
    {
      question: "What is HexForge?",
      body: "HexForge is a tool that takes a hex map that you creates and procedurally generates a more hand-drawn map, taking what you made and bringing it to life.\n This tool is designed for Game Master's who want to create beautiful maps that they can hand out to players (or hang on their wall) but don't necessary have the time, energy, or artistic skill to do so. It's meant to be simple and fast.",
    },
    {
      question: "Exporting Hex Maps",
      body: "The hex version of your map can also be extremely useful on your side as the Game Master so, of course, you can export it as well!",
    },
    {
      question: "Types of Maps",
      body: "HexForge specializes in overworld map, either at the world or region level. For examples, check out our 'Community' page in the header.",
    },
    {
      question: "Map Ownership",
      body: "You own whatever you make in HexForge, although you're only allowed to sell your creations with the 'Professional' Tier, although, even if you cancel, you'll still have access to any maps you previously made.",
    },
    {
      question: "Getting Started",
      body: "All you need an account and an internet connection.\n Our Discord community will be happy to answer any questions you have.",
    },
    {
      question: "Offline Mode",
      body: "Currently we don't offer an offline version of our tools.",
    },
    {
      question: "Payment Methods",
      body: "You can currently pay with Credit or Debit Cards via Stripe.",
    },
    {
      question: "Canceling My Subscriptions",
      body: "You can cancel your subscription at any time and retain access to the platform and perks until the next time you would have been billed.\n You'll still be able to access your maps but won't be able to modify more than the first three you created.",
    },
  ];

  const scrollToID = (id: string) => {
    const scrollElement = document.getElementById(id);
    if (scrollElement) {
      const { top } = scrollElement.getBoundingClientRect();
      window.scrollTo({
        behavior: "smooth",
        top: top + (window.scrollY || document.documentElement.scrollTop) - 65,
      });
    }
  };

  return (
    <div className="faq page">
      <div>
        <h1>F.A.Q.s</h1>
        <ul>
          {faqs.map(({ question }, index) => {
            return (
              <li key={index} onClick={(_) => scrollToID(question + index)}>
                {question}
              </li>
            );
          })}
        </ul>
        <div>
          {faqs.map(({ question, body }, index) => {
            return (
              <div id={question + index} className="question" key={index}>
                <h2>{question}</h2>
                <div>
                  <p>{body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
