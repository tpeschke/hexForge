export interface PriceOption {
  name: string;
  price: string;
  subtitle: string;
  benefits: string[];
}

const priceOptions: PriceOption[] = [
  {
    name: "Free",
    price: "$0",
    subtitle: "For those just exploring",
    benefits: ["Personal Use", "Exporting", "3 Maps"],
  },
  {
    name: "Creator",
    price: "$7.99",
    subtitle: "For those who want a little bit more",
    benefits: ["Personal Use", "Exporting", "100 Maps", "Clone Maps"],
  },
  {
    name: "Professional",
    price: "$14.99",
    subtitle:
      "For those who want to use their maps commerically (or don't want to hit their map limit again)",
    benefits: ["Commerical Use", "Exporting", "Unlimited Maps", "Clone Maps"],
  },
];

export default priceOptions;
