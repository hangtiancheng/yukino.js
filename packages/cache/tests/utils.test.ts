import { networkInterfaces } from "node:os";
import { Server } from "../src/server.js";
import { describe, it, expect } from "vitest";
import { validPeerAddr, getLocalIP } from "../src/utils.js";

describe("validPeerAddr", () => {
  it("accepts localhost with port", () => {
    expect(validPeerAddr("localhost:8001")).toBe(true);
  });

  it("accepts IPv4 with port", () => {
    expect(validPeerAddr("127.0.0.1:8001")).toBe(true);
    expect(validPeerAddr("192.168.1.1:50051")).toBe(true);
  });

  it("rejects addresses without port", () => {
    expect(validPeerAddr("bad")).toBe(false);
    expect(validPeerAddr("localhost")).toBe(false);
  });

  it("validates IPv6 literals, IPv4 octets, hostnames and port boundaries", () => {
    expect(validPeerAddr("[::1]:65535")).toBe(true);
    expect(validPeerAddr("cache.example.org:1")).toBe(true);
    for (const address of [
      "[::::]:80",
      "256.0.0.1:80",
      "localhost:65536",
      "localhost:0",
      "localhost:+123",
      "bad..example:80",
    ]) {
      expect(validPeerAddr(address)).toBe(false);
    }
  });

  it("rejects unqualified hosts other than localhost", () => {
    expect(validPeerAddr("bad:8001")).toBe(false);
  });
});

it("returns an external IPv4 address or reports that none is available", () => {
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((entry) => entry?.family === "IPv4" && !entry.internal)
    .map((entry) => entry?.address);
  if (addresses.length) expect(addresses).toContain(getLocalIP());
  else expect(getLocalIP).toThrow("no valid local IP found");
});

it("refuses to start a TLS server without a complete credential pair", () => {
  for (const options of [
    {},
    { keyFile: "key.pem" },
    { certFile: "cert.pem" },
  ]) {
    expect(
      () => new Server("127.0.0.1:8001", "test", { tls: true, ...options }),
    ).toThrow("TLS requires certFile and keyFile");
  }
});
