import MyPromise from "../src/my-promise.js";
const promise = new MyPromise<string>((resolve) => {
  console.log("promise is pending");
  setTimeout(() => {
    resolve("promise is fulfilled");
  }, 3000);
});

promise.then((value) => {
  console.log("first .then() callback:", value);
});

promise.then((value) => {
  console.log("second .then() callback:", value);
});

promise.then((value) => {
  console.log("third .then() callback:", value);
});

setTimeout(() => {
  console.log("after 5s");
  promise.then((value) => {
    console.log("fourth .then() callback:", value);
    return "fourth then";
  });
}, 5000);
