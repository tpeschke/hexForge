import "./pricing.css";
import priceOptions from "./utils/pricingOptions";

export default function Pricing() {
  return (
    <div id="pricing" className="pricing">
      <h1>Pricing</h1>
      <div className="options">
        {priceOptions.map(({ name, price, subtitle, benefits }) => {
          return (
            <div key={name}>
              <h2>{name}</h2>
              <h3>
                {price} <span>USD / Month</span>
              </h3>
              <p>{subtitle}</p>
              <ul>
                {benefits.map((benefit, index) => (
                  <li key={index}>{benefit}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
