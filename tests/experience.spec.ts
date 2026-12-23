import { expect,test,type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { defaultWrap,type Tree,type Message } from "../src/lib/model";
const slug="UiTest0001";
const makeTree=(overrides:Partial<Tree>={}):Tree=>({
  ownerName:"Maya",occasion:"new-year",revealAt:"2027-01-01T00:00:00.000Z",timezone:"UTC",
  revealed:false,serverNow:"2026-12-23T00:00:00.000Z",gifts:[],isOwner:false,...overrides,
});
async function tabTo(page:Page,pin:string){
  for(let tries=0;tries<55;tries++){
    if(await page.evaluate(()=>document.activeElement?.getAttribute("data-pin"))===pin)return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Keyboard could not reach ${pin}`);
}
async function activateStudio(page:Page){
  const stage=page.locator('[data-pin="three-tree"] [data-pin="three-render-surface"]');
  await expect(stage).toHaveAttribute("data-renderer",/standby|software|webgl/,{timeout:20000});
  if(await stage.getAttribute("data-renderer")!=="webgl")await page.getByRole("button",{name:"Explore in 3D"}).click();
  await expect(stage).toHaveAttribute("data-renderer","webgl",{timeout:20000});
  return stage;
}

test("forty gift targets fit and the list is keyboard accessible",async({page},testInfo)=>{
  const gifts=Array.from({length:40},(_,slot)=>({id:randomUUID(),slot,wrap:defaultWrap}));
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:makeTree({gifts})}));
  await page.goto(`/t/${slug}`);
  await activateStudio(page);
  await expect(page.locator(".gift-target")).toHaveCount(40);
  await expect(page.getByRole("button",{name:"Tree is full"})).toBeDisabled();
  const positions=await page.locator(".gift-target").evaluateAll(elements=>elements.map(element=>{
    const box=element.getBoundingClientRect();return {width:box.width,height:box.height,left:box.left,right:box.right,top:box.top,bottom:box.bottom};
  }));
  expect(positions.every(box=>box.width>=44&&box.height>=44)).toBe(true);
  for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++){
    const a=positions[i],b=positions[j];
    expect(Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5).toBe(false);
  }
  await page.screenshot({path:testInfo.outputPath("full-tree.png")});
  await page.getByRole("button",{name:"List view"}).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".gift-row")).toHaveCount(40);
  await page.locator('[data-pin="list-gift-39"]').focus();await page.keyboard.press("Enter");
  await expect(page.locator('[data-pin="gift-selection-label"]')).toContainText("Gift 40");
});

test("the 3D scene displays actual gifts and supports direct picking",async({page},testInfo)=>{
  const tree=makeTree();
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:tree}));
  await page.goto(`/t/${slug}`);
  const stage=await activateStudio(page);
  await stage.screenshot({path:testInfo.outputPath("empty-studio.png"),omitBackground:true,style:".scene-rotation{visibility:hidden!important}html,body,.three-tree{background:transparent!important}"});
  tree.gifts.push({id:randomUUID(),slot:0,wrap:defaultWrap});
  await page.reload();
  await activateStudio(page);
  const bounds=await stage.boundingBox();
  if(!bounds)throw new Error("Missing 3D studio");
  await page.mouse.click(bounds.x+bounds.width*.477,bounds.y+bounds.height*.755);
  await expect(page.locator('[data-pin="gift-selection-label"]')).toContainText("Gift 1");
});

test("message-first sender flow submits the chosen wrap and exposes the edit link",async({page},testInfo)=>{
  const tree=makeTree();
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:tree}));
  await page.route(`**/api/trees/${slug}/gifts`,async route=>{
    const data=route.request().postDataJSON();
    expect(data).toMatchObject({senderName:"Alex",message:"Happy New Year!",wrap:{shape:"tall",paper:"fern",ribbon:"cream"}});
    expect(data.key).toMatch(/^[A-Za-z0-9_-]{22}$/);
    tree.gifts.push({id:data.id,slot:0,wrap:data.wrap});
    await route.fulfill({status:201,json:{id:data.id,slot:0}});
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto(`/t/${slug}`);
  await page.getByRole("button",{name:"Wrap a gift"}).click();
  await page.getByLabel("Your name").fill("Alex");await page.getByLabel("Your message").fill("Happy New Year!");
  await page.getByRole("button",{name:"Choose wrapping"}).click();
  await page.getByRole("button",{name:"tall"}).click();await page.getByRole("button",{name:"fern"}).click();
  await page.screenshot({path:testInfo.outputPath("wrapping.png"),fullPage:true});
  await page.getByRole("button",{name:"Preview gift"}).click();
  await page.getByRole("button",{name:"Seal and send"}).click();
  await expect(page.getByRole("heading",{name:"Sealed."})).toBeVisible();
  await expect(page.getByLabel("Private link")).toHaveValue(/\/g\/[a-f0-9-]+#[A-Za-z0-9_-]{22}$/);
  await page.getByRole("button",{name:"Back to the tree"}).click();
  await expect(page.getByRole("button",{name:"Gift 1"})).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.locator('[data-pin="status-notice"]')).toContainText("offline");
  await page.context().setOffline(false);
});

test("the owner can leave a gift from both the private and shared tree links",async({page})=>{
  const tree=makeTree({isOwner:true});
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:tree}));
  await page.route(`**/api/trees/${slug}/gifts`,async route=>{
    const data=route.request().postDataJSON();
    expect(data.senderName).toBe("Maya");
    const slot=tree.gifts.length;
    tree.gifts.push({id:data.id,slot,wrap:data.wrap});
    await route.fulfill({status:201,json:{id:data.id,slot}});
  });
  for(const path of [`/t/${slug}/open`,`/t/${slug}`]){
    await page.goto(path);
    await expect(page.getByRole("button",{name:"Share tree"})).toBeVisible();
    await page.getByRole("button",{name:"Wrap a gift"}).click();
    await page.getByLabel("Your name").fill("Maya");
    await page.getByLabel("Your message").fill("A wish for my own tree");
    await page.getByRole("button",{name:"Choose wrapping"}).click();
    await page.getByRole("button",{name:"Preview gift"}).click();
    const giftStage=page.locator('[data-pin="three-gift"] [data-pin="three-render-surface"]');
    await expect(giftStage).toHaveAttribute("data-wrap-closed","0.00",{timeout:20000});
    await page.getByRole("button",{name:"Seal and send"}).click();
    await expect(giftStage).toHaveAttribute("data-gift-phase","wrapping");
    await expect(page.getByRole("heading",{name:"Sealed."})).toBeVisible();
    await page.getByRole("button",{name:"Back to the tree"}).click();
    await expect(page.getByRole("button",{name:`Gift ${tree.gifts.length}`})).toBeVisible();
  }
});

test("owner exports an escaped keepsake, opens one message and makes a reply image",async({page},testInfo)=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"canShare",{value:()=>false,configurable:true}));
  const gift:Message={id:randomUUID(),slot:0,wrap:defaultWrap,senderName:"Alex",message:"<script>alert(1)</script> & happy new year!"};
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:makeTree({isOwner:true,revealed:true,gifts:[{id:gift.id,slot:0,wrap:gift.wrap}]})}));
  await page.route(`**/api/trees/${slug}/messages`,route=>route.fulfill({json:{gifts:[gift]}}));
  await page.goto(`/t/${slug}/open`);
  await page.getByRole("button",{name:"Open gifts"}).click();
  await expect(page.locator('[data-pin="revealed-message"]')).toHaveText(gift.message);
  await expect(page.locator('[data-pin="three-gift"] [data-pin="three-render-surface"]')).toHaveAttribute("data-gift-phase","opening",{timeout:20000});
  await expect(page.locator('[data-pin="three-gift"] [data-pin="three-render-surface"]')).toHaveAttribute("data-wrap-closed","0.00",{timeout:20000});
  await page.screenshot({path:testInfo.outputPath("revealed.png")});
  await page.getByRole("button",{name:"Done"}).click();
  const [keepsake]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download keepsake"}).click()]);
  const html=await readFile(await keepsake.path(),"utf8");
  expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  expect(html).not.toContain("<script>");
  await page.getByRole("button",{name:"Make a thank-you card"}).click();
  await page.getByLabel("Your thank-you message").fill("Thank you for thinking of me.");
  const [card]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Share card"}).click()]);
  expect(card.suggestedFilename()).toBe("unopened-thank-you.png");
});

test("calendar reminder preserves the UTC reveal instant",async({page})=>{
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:makeTree({isOwner:true,timezone:"Asia/Kolkata",revealAt:"2026-12-31T18:30:00.000Z"})}));
  await page.goto(`/t/${slug}/open`);
  const [calendar]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Add opening reminder"}).click()]);
  expect(await readFile(await calendar.path(),"utf8")).toContain("DTSTART:20261231T183000Z");
});

test("owner and sender flows can be completed using keyboard controls",async({page})=>{
  let owner=false;
  await page.route("**/api/trees",route=>route.fulfill({status:201,json:{slug,key:"AAAAAAAAAAAAAAAAAAAAAA"}}));
  await page.route("**/api/session",route=>{owner=true;return route.fulfill({json:{ok:true}});});
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({json:makeTree({isOwner:owner})}));
  await page.route(`**/api/trees/${slug}/gifts`,route=>route.fulfill({status:201,json:{id:randomUUID(),slot:0}}));
  await page.goto("/");
  await tabTo(page,"start-tree");await page.keyboard.press("Enter");
  await tabTo(page,"owner-name");await page.keyboard.type("Keyboard owner");
  await tabTo(page,"create-tree");await page.keyboard.press("Enter");
  await expect(page.getByRole("heading",{name:"Keep your key."})).toBeVisible();
  await tabTo(page,"saved-key");await page.keyboard.press("Enter");
  await tabTo(page,"open-own-tree");await page.keyboard.press("Enter");
  await expect(page.getByRole("button",{name:"Share tree"})).toBeVisible();
  await tabTo(page,"share-tree");await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog",{name:"Share tree"})).toBeVisible();
  await page.keyboard.press("Escape");await expect(page.getByRole("dialog")).toHaveCount(0);
  owner=false;
  await page.goto(`/t/${slug}`);
  await tabTo(page,"wrap-gift");await page.keyboard.press("Enter");
  await tabTo(page,"sender-name");await page.keyboard.type("Keyboard sender");
  await tabTo(page,"gift-message");await page.keyboard.type("A wish from the keyboard");
  await tabTo(page,"next-wrap");await page.keyboard.press("Enter");
  await tabTo(page,"shape-wide");await page.keyboard.press("Enter");
  await tabTo(page,"next-preview");await page.keyboard.press("Enter");
  await tabTo(page,"seal-send");await page.keyboard.press("Enter");
  await expect(page.getByRole("heading",{name:"Sealed."})).toBeVisible();
  await tabTo(page,"sent-done");await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
