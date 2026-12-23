import { expect, test } from "@playwright/test";

test("landing loads with the specified paper-night design", async ({ page }, testInfo) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Unopened");
  const developer = page.getByRole("navigation",{name:"Developer links"});
  for (const [name,url] of [
    ["Support me as a dev","https://www.buymeachai.in/sajalmalhotra"],
    ["Reach out","https://sajal-malhotra.github.io/sajalm/"],
  ]) {
    const link=developer.getByRole("link",{name,exact:true});
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href",url);
    await expect(link).toHaveAttribute("target","_blank");
    await expect(link).toHaveAttribute("rel","noopener noreferrer");
  }
  await expect(page.getByRole("heading", { name: /Sealed until the day/ })).toBeVisible();
  await expect(page.getByRole("button",{name:/Start a tree/})).toBeVisible();
  const stage=page.locator('[data-pin="three-render-surface"]');
  await expect(stage).toHaveAttribute("data-renderer",/standby|software|webgl/,{timeout:20000});
  if(await stage.getAttribute("data-renderer")!=="webgl")await page.getByRole("button",{name:"Explore in 3D"}).click();
  await expect(stage).toHaveAttribute("data-renderer","webgl",{timeout:20000});
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(stage).toHaveAttribute("data-ambient-occlusion","ssao");
  await page.evaluate(() => document.fonts.ready);
  const display = page.locator('[data-pin="landing-title"]');
  await expect(display).toHaveCSS("font-family", /Young Serif/);
  await expect(page.locator("body")).toHaveCSS("font-family", /Atkinson Hyperlegible/);
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(236, 239, 233)");
  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      paper: style.getPropertyValue("--color-paper").trim(),
      slate: style.getPropertyValue("--color-slate").trim(),
      accent: style.getPropertyValue("--color-accent").trim(),
      fontsLoaded: document.fonts.check('16px "Young Serif"')
        && document.fonts.check('16px "Atkinson Hyperlegible"'),
      fits: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  expect(tokens).toMatchObject({
    paper: "#fafbf9",
    slate: "#637067",
    accent: "#213d31",
    fontsLoaded: true,
    fits: true,
  });
  expect(await page.locator("main, main *").evaluateAll((elements) =>
    elements.every((element) => element.hasAttribute("data-pin")),
  )).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("landing.png"), fullPage: true });
  const still=await stage.screenshot({path:testInfo.outputPath("tree-studio.png"),omitBackground:true,style:".scene-rotation{visibility:hidden!important}html,body,.three-tree{background:transparent!important}"});
  const backgroundAlpha=await page.evaluate(async(encoded)=>{
    const img=await createImageBitmap(await (await fetch(`data:image/png;base64,${encoded}`)).blob());
    const canvas=document.createElement("canvas");canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext("2d")!;ctx.drawImage(img,0,0);
    return ctx.getImageData(8,8,1,1).data[3];
  },still.toString("base64"));
  expect(backgroundAlpha).toBeLessThan(10);
  const angle=await stage.getAttribute("data-view-angle");
  await page.getByRole("button",{name:"Rotate right"}).click();
  await expect(stage).not.toHaveAttribute("data-view-angle",angle!);
  await expect(stage).toHaveAttribute("data-motion","settled",{timeout:15000});
  await page.getByRole("button",{name:/Start a tree/}).click();
  await expect(page.getByRole("heading",{name:"Make your tree."})).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeVisible();
  await expect(page.getByRole("button",{name:"Create my tree"})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath("create.png"),fullPage:true});
});
