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
  await page.screenshot({path:testInfo.outputPath("clean-tree-page.png")});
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
    const isPrivateRoute=path.endsWith("/open");
    await page.goto(path);
    if(isPrivateRoute){
      await expect(page.getByRole("button",{name:"Share tree"})).toBeVisible();
      await expect(page.getByRole("button",{name:"Delete tree"})).toBeVisible();
    }else{
      await expect(page.getByRole("button",{name:"Share to Story"})).toBeVisible();
      await expect(page.getByRole("link",{name:"Make your own tree"})).toBeVisible();
      await expect(page.getByRole("link",{name:"Open owner view"})).toHaveCount(0);
      await expect(page.getByRole("button",{name:"Delete tree"})).toHaveCount(0);
      await expect(page.getByRole("button",{name:"Add opening reminder"})).toHaveCount(0);
    }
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

test("Instagram Story preview copies only the public link, falls back to PNG download, and excludes private keys and messages",async({page},testInfo)=>{
  const ownerKey="OWNER_SECRET_KEY_12345";
  const secretSender="SecretFriend";
  const secretMessage="PRIVATE_WISH_NEVER_EXPORT";
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"canShare",{value:()=>false,configurable:true});
    const w=window as unknown as {__copied?:string};
    Object.defineProperty(navigator,"clipboard",{
      value:{writeText:async(text:string)=>{w.__copied=text;}},
      configurable:true,
    });
  });

  // 1) Post-creation "Share with friends" flow
  await page.route("**/api/trees",route=>route.fulfill({status:201,json:{slug,key:ownerKey}}));
  await page.goto("/");
  await page.getByRole("button",{name:/Start a tree/}).click();
  await page.getByLabel("Your name").fill("Maya");
  await page.getByRole("button",{name:"Create my tree"}).click();
  await expect(page.getByRole("heading",{name:"Keep your key."})).toBeVisible();
  await page.getByRole("button",{name:"I saved my link"}).click();
  await expect(page.getByRole("heading",{name:"Your tree is ready."})).toBeVisible();

  const previewImg=page.locator('[data-pin="story-preview-image"]');
  await expect(previewImg).toBeVisible({timeout:15000});
  const dims=await previewImg.evaluate((el:HTMLImageElement)=>({w:el.naturalWidth,h:el.naturalHeight}));
  expect(dims).toEqual({w:1080,h:1920});

  await page.getByRole("button",{name:"Copy public link"}).click();
  const copiedCreate=await page.evaluate(()=>(window as unknown as {__copied?:string}).__copied||"");
  expect(copiedCreate).toMatch(new RegExp(`/t/${slug}$`));
  expect(copiedCreate).not.toContain("/open");
  expect(copiedCreate).not.toContain("#");
  expect(copiedCreate).not.toContain(ownerKey);

  // Share button automatically falls back to PNG download when navigator.canShare is unavailable
  const [fallbackDownload]=await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button",{name:"Share to Story"}).click(),
  ]);
  expect(fallbackDownload.suggestedFilename()).toBe(`unopened-story-${slug}.png`);
  const fallbackBytes=await readFile(await fallbackDownload.path());
  expect(fallbackBytes.subarray(0,8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(fallbackBytes.toString("latin1")).not.toContain(ownerKey);

  // 2) Owner tree page with private key in URL hash + gift message present on server
  const gift:Message={id:randomUUID(),slot:0,wrap:defaultWrap,senderName:secretSender,message:secretMessage};
  await page.route("**/api/session",route=>route.fulfill({json:{ok:true}}));
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({
    json:makeTree({isOwner:true,gifts:[{id:gift.id,slot:0,wrap:gift.wrap}]}),
  }));
  await page.route(`**/api/trees/${slug}/messages`,route=>route.fulfill({json:{gifts:[gift]}}));

  await page.goto(`/t/${slug}/open#${ownerKey}`);
  await page.getByRole("button",{name:"Share tree"}).click();
  const dialog=page.getByRole("dialog",{name:"Share tree"});
  await expect(dialog).toBeVisible();
  const modalPreview=dialog.locator('[data-pin="story-preview-image"]');
  await expect(modalPreview).toBeVisible({timeout:15000});
  await page.screenshot({path:testInfo.outputPath("story-preview-ui.png")});

  const dialogText=await dialog.innerText();
  const publicInputValue=await dialog.locator('[data-pin="public-link-field"]').inputValue();
  expect(publicInputValue).toMatch(new RegExp(`/t/${slug}$`));
  for(const forbidden of [ownerKey,secretSender,secretMessage,"/open","#"]){
    expect(dialogText).not.toContain(forbidden);
    expect(publicInputValue).not.toContain(forbidden);
  }

  await dialog.getByRole("button",{name:"Copy public link"}).click();
  const copiedModal=await page.evaluate(()=>(window as unknown as {__copied?:string}).__copied||"");
  expect(copiedModal).toMatch(new RegExp(`/t/${slug}$`));
  expect(copiedModal).not.toContain(ownerKey);
  expect(copiedModal).not.toContain("/open");

  const [explicitDownload]=await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button",{name:"Download Story PNG"}).click(),
  ]);
  expect(explicitDownload.suggestedFilename()).toBe(`unopened-story-${slug}.png`);
  await explicitDownload.saveAs(testInfo.outputPath("story-card-export.png"));
  const exportBytes=await readFile(testInfo.outputPath("story-card-export.png"));
  expect(exportBytes.subarray(0,8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(exportBytes.readUInt32BE(16)).toBe(1080);
  expect(exportBytes.readUInt32BE(20)).toBe(1920);
  const exportLatin=exportBytes.toString("latin1");
  expect(exportLatin).not.toContain(ownerKey);
  expect(exportLatin).not.toContain(secretSender);
  expect(exportLatin).not.toContain(secretMessage);
});

test("public tree links never expose delete or owner moderation controls even when the browser holds an owner session",async({page})=>{
  const giftId=randomUUID();
  let messagesRequested=false;
  await page.route(`**/api/trees/${slug}/messages`,route=>{
    messagesRequested=true;
    return route.fulfill({json:{gifts:[]}});
  });

  // Locked public link with an owner session cookie present (isOwner: true)
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({
    json:makeTree({isOwner:true,revealed:false,gifts:[{id:giftId,slot:0,wrap:defaultWrap}]}),
  }));
  await page.goto(`/t/${slug}`);
  await expect(page.getByRole("button",{name:"Wrap a gift"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Delete tree"})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Add opening reminder"})).toHaveCount(0);
  await page.getByRole("button",{name:"Gift 1"}).click();
  await expect(page.locator('[data-pin="gift-selection-label"]')).toContainText("Gift 1");
  await expect(page.getByRole("button",{name:"Hide gift"})).toHaveCount(0);

  // Revealed public link with an owner session cookie present
  await page.unroute(`**/api/trees/${slug}`);
  await page.route(`**/api/trees/${slug}`,route=>route.fulfill({
    json:makeTree({isOwner:true,revealed:true,gifts:[{id:giftId,slot:0,wrap:defaultWrap}]}),
  }));
  await page.goto(`/t/${slug}`);
  await expect(page.locator('[data-pin="tree-opened-public"]')).toBeVisible();
  await expect(page.getByRole("button",{name:"Delete tree"})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Open gifts"})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Download keepsake"})).toHaveCount(0);
  expect(messagesRequested).toBe(false);
});
